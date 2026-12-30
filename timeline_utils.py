"""
timeline_utils.py — Pure Python stdlib helpers for building form-coaching timeline events.

Converts per-frame mistake observations and rep-level scoring outputs into
noise-filtered, sorted timeline intervals with the exact schema:
    {"start": float, "end": float, "joint": str, "issue": str, "severity": "warning" | "high", "cue": str}

No OpenCV, MediaPipe, or NumPy imports are used here so these helpers can be
imported and tested in lightweight environments.
"""
from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Any, Iterable, Literal

Severity = Literal["warning", "high"]

_SEVERITY_RANK: dict[str, int] = {"warning": 1, "high": 2}
_DEFAULT_FPS = 30.0
_FLOAT_EPS = 1e-9

# Metadata matching pipeline.py and form_scorer.py so frame-level and rep-level
# events share identical joint/issue labels for clean deduplication.
_FAULT_META: dict[str, dict[str, dict[str, str]]] = {
    "squat": {
        "lean": {
            "joint": "torso",
            "issue": "Excessive forward torso lean",
            "cue": "Keep your chest up and back straight",
            "anchor": "bottom",
        },
        "heels": {
            "joint": "ankle",
            "issue": "Heels lifting off the floor",
            "cue": "Keep your heels planted on the floor",
            "anchor": "bottom",
        },
        "knees": {
            "joint": "knee",
            "issue": "Knees caving inward",
            "cue": "Push your knees outward over your toes",
            "anchor": "bottom",
        },
        "depth": {
            "joint": "knee",
            "issue": "Insufficient squat depth",
            "cue": "Lower your hips until knees reach parallel",
            "anchor": "bottom",
        },
        "tempo": {
            "joint": "tempo",
            "issue": "Lowering phase too fast",
            "cue": "Slow down on the way down",
            "anchor": "descent",
        },
    },
    "pushup": {
        "sag": {
            "joint": "hip",
            "issue": "Hips sagging below body line",
            "cue": "Lift your hips and squeeze your glutes",
            "anchor": "bottom",
        },
        "pike": {
            "joint": "hip",
            "issue": "Hips piking too high",
            "cue": "Lower your hips into a straight line",
            "anchor": "bottom",
        },
        "head": {
            "joint": "neck",
            "issue": "Head dropping toward floor",
            "cue": "Keep your head aligned with your spine",
            "anchor": "bottom",
        },
        "depth": {
            "joint": "elbow",
            "issue": "Insufficient push-up depth",
            "cue": "Lower your chest closer to the floor",
            "anchor": "bottom",
        },
        "tempo": {
            "joint": "tempo",
            "issue": "Lowering phase too fast",
            "cue": "Slow down on the way down",
            "anchor": "descent",
        },
        "lockout": {
            "joint": "elbow",
            "issue": "Incomplete arm lockout",
            "cue": "Lock out your arms at the top",
            "anchor": "end",
        },
    },
}

_REP_LEVEL_FAULTS = ("depth", "tempo", "lockout")
_MIN_POINTS_LOST_WARNING = 5.0


@dataclass(frozen=True)
class FrameMistake:
    """A single form mistake observed on an analysed frame."""

    frame_idx: int
    issue_key: str
    joint: str
    issue: str
    severity: Severity
    cue: str


def _safe_fps(fps: float) -> float:
    try:
        value = float(fps)
    except (TypeError, ValueError):
        return _DEFAULT_FPS
    if not math.isfinite(value) or value <= 0.0:
        return _DEFAULT_FPS
    return value


def _normalize_severity(severity: Any) -> Severity:
    return "high" if severity == "high" else "warning"


def _normalize_mistake(item: FrameMistake | dict[str, Any]) -> FrameMistake:
    if isinstance(item, FrameMistake):
        return FrameMistake(
            frame_idx=int(item.frame_idx),
            issue_key=str(item.issue_key),
            joint=str(item.joint),
            issue=str(item.issue),
            severity=_normalize_severity(item.severity),
            cue=str(item.cue),
        )
    return FrameMistake(
        frame_idx=int(item["frame_idx"]),
        issue_key=str(item["issue_key"]),
        joint=str(item["joint"]),
        issue=str(item["issue"]),
        severity=_normalize_severity(item.get("severity", "warning")),
        cue=str(item["cue"]),
    )


def _format_event(
    start: float,
    end: float,
    joint: str,
    issue: str,
    severity: str,
    cue: str,
) -> dict[str, Any]:
    return {
        "start": round(float(start), 2),
        "end": round(float(end), 2),
        "joint": str(joint),
        "issue": str(issue),
        "severity": _normalize_severity(severity),
        "cue": str(cue),
    }


def _event_sort_key(event: dict[str, Any]) -> tuple[float, float, str, str]:
    return (
        float(event["start"]),
        float(event["end"]),
        str(event["joint"]),
        str(event["issue"]),
    )


def _overlaps_same_issue(candidate: dict[str, Any], events: Iterable[dict[str, Any]]) -> bool:
    c_joint = candidate["joint"]
    c_issue = candidate["issue"]
    c_start = float(candidate["start"])
    c_end = float(candidate["end"])
    for ev in events:
        if ev.get("joint") != c_joint or ev.get("issue") != c_issue:
            continue
        if c_start < float(ev["end"]) and c_end > float(ev["start"]):
            return True
    return False


def _clamp_interval(
    start: float,
    end: float,
    min_duration_s: float,
    duration_s: float | None,
) -> tuple[float, float] | None:
    s = max(0.0, float(start))
    e = max(s, float(end))

    if duration_s is not None:
        try:
            dur = float(duration_s)
        except (TypeError, ValueError):
            dur = -1.0
        if not math.isfinite(dur) or dur <= 0.0:
            return None
        if dur + _FLOAT_EPS < min_duration_s:
            return None
        e = min(e, dur)
        s = min(s, e)
        if e - s + _FLOAT_EPS < min_duration_s:
            shortfall = min_duration_s - (e - s)
            expand_left = min(s, shortfall / 2.0)
            s -= expand_left
            shortfall -= expand_left
            expand_right = min(dur - e, shortfall)
            e += expand_right
            shortfall -= expand_right
            if shortfall > 0.0:
                s = max(0.0, s - shortfall)
    else:
        if e - s + _FLOAT_EPS < min_duration_s:
            e = s + min_duration_s

    r_start = round(s, 2)
    r_end = round(e, 2)
    if r_end - r_start + _FLOAT_EPS < min_duration_s:
        target_end = round(r_start + min_duration_s, 2)
        if duration_s is None or target_end <= float(duration_s) + _FLOAT_EPS:
            r_end = min(target_end, round(float(duration_s), 2)) if duration_s is not None else target_end
        else:
            r_end = round(float(duration_s), 2)
            r_start = max(0.0, round(r_end - min_duration_s, 2))

    if r_end - r_start + _FLOAT_EPS < min_duration_s:
        return None
    return r_start, r_end


def _fault_severity(fault: str, rep: dict[str, Any]) -> Severity:
    valid = bool(rep.get("valid", True))
    main_fault = rep.get("main_fault")
    measured = rep.get("measured") or {}

    if not valid and main_fault == fault:
        return "high"
    if fault in ("knees", "sag"):
        return "high"
    if fault == "lean":
        try:
            if float(measured.get("lean", 0.0)) > 60.0:
                return "high"
        except (TypeError, ValueError):
            pass
    if fault == "heels":
        try:
            if float(measured.get("heels", 0.0)) > 0.15:
                return "high"
        except (TypeError, ValueError):
            pass
    return "warning"


def merge_timeline_events(
    frame_mistakes: Iterable[FrameMistake | dict[str, Any]],
    fps: float,
    min_duration_s: float = 0.4,
) -> list[dict[str, Any]]:
    """
    Group per-frame mistakes by ``issue_key``, merge consecutive analysed frames
    into intervals, filter out intervals shorter than ``min_duration_s``, and
    return sorted timeline event dicts.
    """
    if not frame_mistakes:
        return []

    safe_fps = _safe_fps(fps)
    grouped: dict[str, dict[int, FrameMistake]] = {}

    for raw in frame_mistakes:
        m = _normalize_mistake(raw)
        by_frame = grouped.setdefault(m.issue_key, {})
        prev = by_frame.get(m.frame_idx)
        if prev is None or _SEVERITY_RANK[m.severity] > _SEVERITY_RANK[prev.severity]:
            by_frame[m.frame_idx] = m

    events: list[dict[str, Any]] = []

    for by_frame in grouped.values():
        sorted_frames = sorted(by_frame.keys())
        if not sorted_frames:
            continue

        start_frame = sorted_frames[0]
        end_frame = sorted_frames[0]
        first = by_frame[start_frame]
        interval_severity = first.severity
        joint = first.joint
        issue = first.issue
        cue = first.cue

        for frame_idx in sorted_frames[1:]:
            cur = by_frame[frame_idx]
            if frame_idx == end_frame + 1:
                end_frame = frame_idx
                if _SEVERITY_RANK[cur.severity] > _SEVERITY_RANK[interval_severity]:
                    interval_severity = cur.severity
            else:
                duration = (end_frame + 1 - start_frame) / safe_fps
                if duration + _FLOAT_EPS >= min_duration_s:
                    events.append(
                        _format_event(
                            start=start_frame / safe_fps,
                            end=(end_frame + 1) / safe_fps,
                            joint=joint,
                            issue=issue,
                            severity=interval_severity,
                            cue=cue,
                        )
                    )
                start_frame = frame_idx
                end_frame = frame_idx
                interval_severity = cur.severity
                joint = cur.joint
                issue = cur.issue
                cue = cur.cue

        duration = (end_frame + 1 - start_frame) / safe_fps
        if duration + _FLOAT_EPS >= min_duration_s:
            events.append(
                _format_event(
                    start=start_frame / safe_fps,
                    end=(end_frame + 1) / safe_fps,
                    joint=joint,
                    issue=issue,
                    severity=interval_severity,
                    cue=cue,
                )
            )

    events.sort(key=_event_sort_key)
    return events


def build_rep_timeline_events(
    reps: list[dict[str, Any]],
    exercise: str,
    duration_s: float | None = None,
    min_duration_s: float = 0.4,
    existing_events: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """
    Build rep-level timeline events (e.g. depth, tempo, lockout, plus live_faults
    when ``existing_events`` is empty) and return them merged with ``existing_events``.

    Any candidate rep-level event whose interval overlaps an existing event for
    the same ``joint`` + ``issue`` is skipped to avoid duplicates.
    """
    base_events: list[dict[str, Any]] = [
        _format_event(
            start=ev["start"],
            end=ev["end"],
            joint=ev["joint"],
            issue=ev["issue"],
            severity=ev.get("severity", "warning"),
            cue=ev["cue"],
        )
        for ev in (existing_events or [])
    ]
    has_existing = bool(base_events)
    meta_map = _FAULT_META.get(str(exercise).lower(), {})
    added_events: list[dict[str, Any]] = []

    if not reps or not meta_map:
        base_events.sort(key=_event_sort_key)
        return base_events

    for rep in reps:
        rep_start = float(rep.get("start_s", 0.0))
        rep_end = float(rep.get("time_s", rep_start))
        if rep_end < rep_start:
            rep_end = rep_start
        rep_bottom = float(rep.get("bottom_s", (rep_start + rep_end) / 2.0))
        rep_bottom = min(max(rep_bottom, rep_start), rep_end)

        points_lost = rep.get("points_lost") or {}
        main_fault = rep.get("main_fault")
        valid = bool(rep.get("valid", True))

        # When no frame-level events exist (e.g. simulated workouts), convert
        # rep live_faults into clean timeline intervals as well.
        if not has_existing:
            for lf in rep.get("live_faults") or []:
                fault = str(lf.get("fault", ""))
                meta = meta_map.get(fault)
                if not meta:
                    continue
                fault_start = float(lf.get("time_s", rep_bottom))
                span = max(min_duration_s, 0.5)
                raw_end = min(rep_end, fault_start + span) if rep_end > fault_start else fault_start + span
                interval = _clamp_interval(fault_start, raw_end, min_duration_s, duration_s)
                if interval is None:
                    continue
                candidate = _format_event(
                    start=interval[0],
                    end=interval[1],
                    joint=meta["joint"],
                    issue=meta["issue"],
                    severity=_fault_severity(fault, rep),
                    cue=meta["cue"],
                )
                if not _overlaps_same_issue(candidate, base_events) and not _overlaps_same_issue(candidate, added_events):
                    added_events.append(candidate)

        # Build list of rep-level faults to emit.
        faults_to_emit: list[str] = []
        for fault in _REP_LEVEL_FAULTS:
            if fault not in meta_map:
                continue
            try:
                lost_val = float(points_lost.get(fault, 0.0))
            except (TypeError, ValueError):
                lost_val = 0.0
            if main_fault == fault or lost_val >= _MIN_POINTS_LOST_WARNING:
                faults_to_emit.append(fault)

        # If there are no frame-level events and main_fault is a pose-level fault
        # (not already emitted via live_faults), include it as a rep fallback.
        if (
            not has_existing
            and main_fault in meta_map
            and main_fault not in faults_to_emit
        ):
            faults_to_emit.append(str(main_fault))

        for fault in faults_to_emit:
            meta = meta_map[fault]
            anchor = meta.get("anchor", "bottom")
            if anchor == "descent":
                raw_start, raw_end = rep_start, rep_bottom
            elif anchor == "end":
                raw_start = max(rep_start, rep_end - max(min_duration_s, 0.5))
                raw_end = rep_end
            else:
                half = max(min_duration_s, 0.5) / 2.0
                raw_start = max(rep_start, rep_bottom - half)
                raw_end = min(rep_end, rep_bottom + half)

            interval = _clamp_interval(raw_start, raw_end, min_duration_s, duration_s)
            if interval is None:
                continue

            severity: Severity = _fault_severity(fault, rep)
            if fault in _REP_LEVEL_FAULTS and not valid and main_fault == fault:
                severity = "high"

            candidate = _format_event(
                start=interval[0],
                end=interval[1],
                joint=meta["joint"],
                issue=meta["issue"],
                severity=severity,
                cue=meta["cue"],
            )
            if not _overlaps_same_issue(candidate, base_events) and not _overlaps_same_issue(candidate, added_events):
                added_events.append(candidate)

    merged = base_events + added_events
    merged.sort(key=_event_sort_key)
    return merged
