"""Unit tests for timeline_utils (pure Python stdlib, no cv2/mediapipe/numpy)."""
from __future__ import annotations

import json
import math
from pathlib import Path
import sys

import pytest

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from timeline_utils import (
    FrameMistake,
    build_rep_timeline_events,
    merge_timeline_events,
)

EXPECTED_KEYS = {"start", "end", "joint", "issue", "severity", "cue"}


def _assert_valid_schema(events: list[dict]) -> None:
    for event in events:
        assert set(event.keys()) == EXPECTED_KEYS
        assert isinstance(event["start"], float)
        assert isinstance(event["end"], float)
        assert event["end"] >= event["start"]
        assert isinstance(event["joint"], str) and event["joint"]
        assert isinstance(event["issue"], str) and event["issue"]
        assert event["severity"] in ("warning", "high")
        assert isinstance(event["cue"], str) and event["cue"]
        assert event["start"] == round(event["start"], 2)
        assert event["end"] == round(event["end"], 2)


def _frames(
    start: int,
    end: int,
    *,
    issue_key: str = "squat_lean",
    joint: str = "torso",
    issue: str = "Excessive forward torso lean",
    severity: str = "warning",
    cue: str = "Keep your chest up and back straight",
) -> list[FrameMistake]:
    return [
        FrameMistake(
            frame_idx=i,
            issue_key=issue_key,
            joint=joint,
            issue=issue,
            severity=severity,
            cue=cue,
        )
        for i in range(start, end + 1)
    ]


class TestModulePurity:
    def test_no_heavy_imports(self):
        import subprocess

        code = (
            "import sys, timeline_utils; "
            "heavy = [m for m in ('cv2', 'mediapipe', 'numpy') if m in sys.modules]; "
            "assert not heavy, f'Unexpected heavy imports: {heavy}'"
        )
        result = subprocess.run(
            [sys.executable, "-c", code],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
        )
        assert result.returncode == 0, result.stderr or result.stdout


class TestMergeTimelineEvents:
    def test_empty_input(self):
        assert merge_timeline_events([], fps=30.0) == []

    @pytest.mark.parametrize("bad_fps", [0, 0.0, -30.0, float("nan"), float("inf"), float("-inf")])
    def test_invalid_fps_defaults_to_30(self, bad_fps):
        # 12 frames at default 30fps == 0.4s -> kept; 11 frames -> dropped.
        kept = merge_timeline_events(_frames(0, 11), fps=bad_fps)
        assert len(kept) == 1
        assert kept[0]["start"] == 0.0
        assert kept[0]["end"] == 0.4
        _assert_valid_schema(kept)

        dropped = merge_timeline_events(_frames(0, 10), fps=bad_fps)
        assert dropped == []

    def test_noise_filter_boundary_30fps(self):
        # 11 frames @ 30fps = 0.3667s -> filtered out
        assert merge_timeline_events(_frames(15, 25), fps=30.0) == []

        # 12 frames @ 30fps = 0.4000s -> kept
        events = merge_timeline_events(_frames(15, 26), fps=30.0)
        assert len(events) == 1
        assert events[0] == {
            "start": 0.5,
            "end": 0.9,
            "joint": "torso",
            "issue": "Excessive forward torso lean",
            "severity": "warning",
            "cue": "Keep your chest up and back straight",
        }
        _assert_valid_schema(events)

    def test_custom_min_duration(self):
        # 6 frames @ 30fps = 0.2s
        assert merge_timeline_events(_frames(0, 5), fps=30.0, min_duration_s=0.4) == []
        events = merge_timeline_events(_frames(0, 5), fps=30.0, min_duration_s=0.2)
        assert len(events) == 1
        assert events[0]["start"] == 0.0
        assert events[0]["end"] == 0.2

    def test_consecutive_merging_and_separate_intervals(self):
        mistakes = (
            _frames(0, 14)      # 15 frames = 0.5s [0.0, 0.5]
            + _frames(16, 20)   # 5 frames  = 0.17s -> noise, dropped (gap at frame 15)
            + _frames(30, 44)   # 15 frames = 0.5s [1.0, 1.5]
        )
        events = merge_timeline_events(mistakes, fps=30.0)
        assert len(events) == 2
        assert (events[0]["start"], events[0]["end"]) == (0.0, 0.5)
        assert (events[1]["start"], events[1]["end"]) == (1.0, 1.5)
        _assert_valid_schema(events)

    def test_simultaneous_issues_sorted_deterministically(self):
        mistakes = (
            _frames(
                15, 30,
                issue_key="squat_lean",
                joint="torso",
                issue="Excessive forward torso lean",
                severity="warning",
                cue="Keep your chest up and back straight",
            )
            + _frames(
                15, 30,
                issue_key="squat_heels",
                joint="ankle",
                issue="Heels lifting off the floor",
                severity="high",
                cue="Keep your heels planted on the floor",
            )
            + _frames(
                0, 12,
                issue_key="pushup_head",
                joint="neck",
                issue="Head dropping toward floor",
                severity="warning",
                cue="Keep your head aligned with your spine",
            )
        )
        events = merge_timeline_events(mistakes, fps=30.0)
        assert len(events) == 3
        assert [(e["start"], e["joint"]) for e in events] == [
            (0.0, "neck"),
            (0.5, "ankle"),
            (0.5, "torso"),
        ]
        _assert_valid_schema(events)

    def test_severity_escalation_within_interval(self):
        mistakes = (
            _frames(0, 5, severity="warning")
            + [
                FrameMistake(
                    frame_idx=6,
                    issue_key="squat_lean",
                    joint="torso",
                    issue="Excessive forward torso lean",
                    severity="high",
                    cue="Keep your chest up and back straight",
                )
            ]
            + _frames(7, 14, severity="warning")
        )
        events = merge_timeline_events(mistakes, fps=30.0)
        assert len(events) == 1
        assert events[0]["severity"] == "high"
        assert events[0]["start"] == 0.0
        assert events[0]["end"] == 0.5
        _assert_valid_schema(events)

    def test_duplicate_frame_idx_dedup_keeps_higher_severity(self):
        # Unsorted input with duplicate frame 3 (warning then high) and frame 4 (high then warning).
        # Total unique consecutive frames = 12 (0..11) -> kept; 11 unique frames even with dupes -> dropped.
        short_with_dupes = _frames(0, 10, severity="warning") + _frames(0, 5, severity="high")
        assert merge_timeline_events(short_with_dupes, fps=30.0) == []

        exact_with_dupes = [
            FrameMistake(3, "squat_lean", "torso", "Excessive forward torso lean", "warning", "Keep your chest up and back straight"),
            FrameMistake(3, "squat_lean", "torso", "Excessive forward torso lean", "high", "Keep your chest up and back straight"),
            FrameMistake(4, "squat_lean", "torso", "Excessive forward torso lean", "high", "Keep your chest up and back straight"),
            FrameMistake(4, "squat_lean", "torso", "Excessive forward torso lean", "warning", "Keep your chest up and back straight"),
        ] + _frames(0, 11, severity="warning")

        events = merge_timeline_events(exact_with_dupes, fps=30.0)
        assert len(events) == 1
        assert events[0]["start"] == 0.0
        assert events[0]["end"] == 0.4
        assert events[0]["severity"] == "high"
        _assert_valid_schema(events)


class TestBuildRepTimelineEvents:
    def test_squat_rep_level_faults(self):
        reps = [
            {
                "rep": 1,
                "start_s": 1.0,
                "bottom_s": 2.0,
                "time_s": 3.0,
                "view": "side",
                "score": 98,
                "valid": True,
                "measured": {"depth": 88.0, "tempo": 1.0, "lean": 20.0, "heels": 0.01},
                "points_lost": {"depth": 0.0, "tempo": 0.0, "lean": 0.0, "heels": 0.0},
                "main_fault": None,
                "cue": "Great rep",
                "live_faults": [],
            },
            {
                "rep": 2,
                "start_s": 4.0,
                "bottom_s": 4.2,
                "time_s": 5.0,
                "view": "side",
                "score": 48,
                "valid": False,
                "measured": {"depth": 122.0, "tempo": 0.2, "lean": 25.0, "heels": 0.02},
                "points_lost": {"depth": 35.0, "tempo": 17.0, "lean": 0.0, "heels": 0.0},
                "main_fault": "depth",
                "cue": "No rep. Go a little deeper",
                "live_faults": [],
            },
        ]
        events = build_rep_timeline_events(reps, "squat", duration_s=6.0)
        _assert_valid_schema(events)
        issues = {e["issue"]: e for e in events}
        assert "Insufficient squat depth" in issues
        assert issues["Insufficient squat depth"]["joint"] == "knee"
        assert issues["Insufficient squat depth"]["severity"] == "high"
        assert issues["Insufficient squat depth"]["end"] - issues["Insufficient squat depth"]["start"] >= 0.4 - 1e-9
        assert "Lowering phase too fast" in issues
        assert issues["Lowering phase too fast"]["joint"] == "tempo"
        assert issues["Lowering phase too fast"]["end"] - issues["Lowering phase too fast"]["start"] >= 0.4 - 1e-9

    def test_pushup_lockout_and_depth(self):
        reps = [
            {
                "rep": 1,
                "start_s": 2.0,
                "bottom_s": 3.0,
                "time_s": 4.0,
                "view": "side",
                "score": 60,
                "valid": False,
                "measured": {"depth": 110.0, "body": 0.02, "tempo": 1.0, "lockout": 142.0, "head": 10.0},
                "points_lost": {"depth": 28.0, "body": 0.0, "tempo": 0.0, "lockout": 9.0, "head": 0.0},
                "main_fault": "depth",
                "cue": "No rep. Chest closer to the floor",
                "live_faults": [],
            }
        ]
        events = build_rep_timeline_events(reps, "pushup", duration_s=5.0)
        _assert_valid_schema(events)
        issues = {e["issue"]: e for e in events}
        assert "Insufficient push-up depth" in issues
        assert issues["Insufficient push-up depth"]["severity"] == "high"
        assert "Incomplete arm lockout" in issues
        assert issues["Incomplete arm lockout"]["joint"] == "elbow"
        assert issues["Incomplete arm lockout"]["end"] <= 5.0

    def test_simulated_live_faults_only_when_no_existing_events(self):
        reps = [
            {
                "rep": 1,
                "start_s": 1.0,
                "bottom_s": 2.0,
                "time_s": 3.0,
                "view": "side",
                "score": 72,
                "valid": True,
                "measured": {"depth": 88.0, "tempo": 1.0, "lean": 55.0, "heels": 0.02},
                "points_lost": {"depth": 0.0, "tempo": 0.0, "lean": 12.5, "heels": 0.0},
                "main_fault": "lean",
                "cue": "Keep your chest up",
                "live_faults": [{"fault": "lean", "time_s": 1.5}],
            }
        ]

        # Empty existing_events -> live_faults converted into timeline event
        sim_events = build_rep_timeline_events(reps, "squat", duration_s=5.0)
        _assert_valid_schema(sim_events)
        assert len(sim_events) == 1
        assert sim_events[0]["joint"] == "torso"
        assert sim_events[0]["issue"] == "Excessive forward torso lean"
        assert sim_events[0]["start"] == 1.5
        assert sim_events[0]["end"] == 2.0

        # Existing frame-level event present for same issue -> skipped, no duplicate
        existing = [
            {
                "start": 1.2,
                "end": 2.2,
                "joint": "torso",
                "issue": "Excessive forward torso lean",
                "severity": "high",
                "cue": "Keep your chest up and back straight",
            }
        ]
        merged = build_rep_timeline_events(reps, "squat", duration_s=5.0, existing_events=existing)
        _assert_valid_schema(merged)
        assert merged == existing

    def test_deduplicates_only_overlapping_same_joint_and_issue(self):
        reps = [
            {
                "rep": 1,
                "start_s": 1.0,
                "bottom_s": 2.0,
                "time_s": 3.0,
                "valid": False,
                "points_lost": {"depth": 30.0},
                "main_fault": "depth",
                "live_faults": [],
            }
        ]
        # Non-overlapping same issue at 5.0-5.8 -> rep depth event at 1.75-2.25 IS kept
        existing = [
            {
                "start": 5.0,
                "end": 5.8,
                "joint": "knee",
                "issue": "Insufficient squat depth",
                "severity": "warning",
                "cue": "Lower your hips until knees reach parallel",
            }
        ]
        merged = build_rep_timeline_events(reps, "squat", duration_s=6.0, existing_events=existing)
        assert len(merged) == 2
        assert merged[0]["start"] < merged[1]["start"]
        _assert_valid_schema(merged)

    def test_clamping_to_duration_bounds(self):
        reps = [
            {
                "rep": 1,
                "start_s": 0.0,
                "bottom_s": 0.05,
                "time_s": 0.1,
                "valid": False,
                "points_lost": {"depth": 35.0},
                "main_fault": "depth",
            }
        ]
        events = build_rep_timeline_events(reps, "squat", duration_s=0.5, min_duration_s=0.4)
        assert len(events) == 1
        assert events[0]["start"] >= 0.0
        assert events[0]["end"] <= 0.5
        assert events[0]["end"] - events[0]["start"] >= 0.4 - 1e-9
        _assert_valid_schema(events)

        # Video shorter than min_duration_s cannot yield >= min_duration_s interval
        assert build_rep_timeline_events(reps, "squat", duration_s=0.3, min_duration_s=0.4) == []

    def test_backwards_compatibility(self):
        # Empty reps & missing optional keys do not crash
        assert build_rep_timeline_events([], "squat") == []
        assert build_rep_timeline_events([{"rep": 1, "start_s": 0.0, "time_s": 1.0}], "squat") == []

        # Legacy report JSON without timeline_events remains valid
        legacy_report = {
            "exercise": "squat",
            "angle_name": "Knee angle",
            "video": "old.mp4",
            "fps": 30.0,
            "duration_s": 10.0,
            "people": [],
            "cues": [],
        }
        round_tripped = json.loads(json.dumps(legacy_report))
        assert round_tripped.get("timeline_events", []) == []
        assert math.isclose(round_tripped["fps"], 30.0)
