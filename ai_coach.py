"""
ai_coach.py — Gemini-powered personalized biomechanics coaching feedback.

Reads GEMINI_API_KEY and optional GEMINI_MODEL (default: 'gemini-2.5-flash') from
environment variables. Returns strict 4-field coaching JSON and degrades cleanly
to a deterministic rule-based fallback if the API key is missing, the SDK is
unavailable, a request times out, or quota is exceeded (never crashes with HTTP 500).
"""
from __future__ import annotations

import json
import os
import re
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from typing import Any

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
REQUEST_TIMEOUT_SECONDS = 15.0

_REQUIRED_FIELDS = ("critique", "focus_drill", "next_session_target", "encouragement")

_DRILL_BY_JOINT = {
    "knee": "Tempo pause squats (3s down, 2s hold) keeping knees stacked over your toes.",
    "torso": "Wall-facing braced squats or light Romanian deadlifts focusing on a neutral spine.",
    "hip": "Slow hip-hinge wall taps with core braced before initiating each rep.",
    "elbow": "Controlled tempo presses with a 1-second pause at the bottom for even arm drive.",
    "wrist": "Light forearm-vertical pressing drills checking wrist-over-elbow alignment.",
    "shoulder": "Scapular protraction lean holds (3 × 15s) keeping elbows fully locked.",
    "neck": "Chin-tucked plank holds focusing your gaze slightly ahead of your fingertips.",
}


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        num = float(value)
        return num if num == num and abs(num) != float("inf") else default
    except (TypeError, ValueError):
        return default


def _extract_top_error(today_session: dict[str, Any]) -> tuple[str | None, str | None]:
    errors = today_session.get("error_breakdown")
    if not isinstance(errors, list) or not errors:
        return None, None
    first = errors[0] if isinstance(errors[0], dict) else None
    if not first:
        return None, None
    issue = str(first.get("issue") or first.get("code") or "").strip() or None
    joint = str(first.get("joint") or "").strip().lower() or None
    return issue, joint


def _build_fallback_feedback(payload: dict[str, Any], notice: str) -> dict[str, Any]:
    exercise = str(payload.get("exercise_type") or "workout").replace("-", " ")
    today = payload.get("today_session") if isinstance(payload.get("today_session"), dict) else {}
    pb = payload.get("personal_best") if isinstance(payload.get("personal_best"), dict) else {}
    recent = payload.get("recent_workouts") if isinstance(payload.get("recent_workouts"), list) else []

    score = round(_safe_float(today.get("accuracy_score"), 0.0))
    reps = int(round(_safe_float(today.get("reps"), 0.0)))
    pb_score = _safe_float(pb.get("best_score"), -1.0)
    top_issue, top_joint = _extract_top_error(today)

    if pb_score >= 0:
        pb_int = round(pb_score)
        delta = score - pb_int
        if delta >= 0:
            critique = (
                f"Your {exercise} session hit {score}% across {reps} reps, matching or beating your "
                f"{pb_int}% personal best. Keep prioritizing consistent joint alignment as volume rises."
            )
        else:
            critique = (
                f"Today's {exercise} score of {score}% sits {abs(delta)}% below your {pb_int}% personal best. "
                + (f"The main factor flagged was: {top_issue}." if top_issue else "Minor tempo drift affected overall consistency.")
            )
    elif recent:
        prev_scores = [_safe_float(w.get("accuracy_score"), score) for w in recent if isinstance(w, dict)]
        avg_prev = round(sum(prev_scores) / max(1, len(prev_scores)))
        diff = score - avg_prev
        trend_word = f"{abs(diff)}% {'above' if diff >= 0 else 'below'}"
        critique = (
            f"You scored {score}% on {exercise} ({trend_word} your recent {avg_prev}% average). "
            + (f"Focus attention on correcting {top_issue.lower()}." if top_issue else "Overall movement consistency stayed solid.")
        )
    else:
        critique = (
            f"Solid baseline {exercise} session at {score}% across {reps} reps. "
            + (f"Your main opportunity to improve is: {top_issue}." if top_issue else "Form markers looked steady throughout the set.")
        )

    focus_drill = _DRILL_BY_JOINT.get(
        top_joint or "",
        "Complete 2 slow warm-up sets using a 3-second lowering tempo while keeping full-body tension.",
    )
    target_score = min(100, max(score + 4, round(pb_score) if pb_score > score else score + 4))
    next_target = (
        f"Reach {target_score}%+ accuracy on your next {exercise} set"
        + (f" while keeping {top_issue.lower()} out of the feedback log." if top_issue else " with smooth, controlled reps.")
    )
    encouragement = (
        "Consistent technique compounds faster than heavier reps — trust the process and own the next set."
    )

    return {
        "critique": critique,
        "focus_drill": focus_drill,
        "next_session_target": next_target,
        "encouragement": encouragement,
        "fallback": True,
        "notice": notice,
    }


def _extract_json_object(raw_text: str) -> dict[str, Any] | None:
    text = (raw_text or "").strip()
    if not text:
        return None
    # Strip optional markdown code fences
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, flags=re.DOTALL)
    if fence_match:
        text = fence_match.group(1)
    else:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end > start:
            text = text[start : end + 1]
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        return None
    if not isinstance(parsed, dict):
        return None
    cleaned: dict[str, str] = {}
    for key in _REQUIRED_FIELDS:
        val = parsed.get(key)
        if not isinstance(val, str) or not val.strip():
            return None
        cleaned[key] = val.strip()
    return cleaned


def _build_prompt(payload: dict[str, Any]) -> str:
    compact = {
        "exercise_type": payload.get("exercise_type"),
        "today_session": payload.get("today_session"),
        "recent_workouts": (payload.get("recent_workouts") or [])[-5:],
        "personal_best": payload.get("personal_best"),
    }
    return (
        "You are an encouraging, technical biomechanics coach inside the BelieveFit app.\n"
        "Analyze this athlete's workout JSON and compare today's performance against their "
        "recent trend and personal best.\n"
        "Return STRICT JSON ONLY (no markdown fences, no extra keys) matching this exact schema:\n"
        "{\n"
        '  "critique": "2-sentence specific critique comparing today against recent trend/PB",\n'
        '  "focus_drill": "One actionable corrective drill for the weakest joint",\n'
        '  "next_session_target": "Concrete measurable target for the next workout",\n'
        '  "encouragement": "Short grounded motivational line"\n'
        "}\n\n"
        f"WORKOUT_DATA:\n{json.dumps(compact, ensure_ascii=False)}"
    )


def _call_gemini(prompt: str, api_key: str, model: str) -> str:
    from google import genai  # type: ignore[import-not-found]
    from google.genai import types  # type: ignore[import-not-found]

    client = genai.Client(api_key=api_key)
    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.4,
            max_output_tokens=400,
        ),
    )
    return getattr(response, "text", "") or ""


def validate_coach_payload(payload: Any) -> tuple[dict[str, Any] | None, str | None]:
    if not isinstance(payload, dict):
        return None, "Request body must be a JSON object."
    exercise = payload.get("exercise_type")
    if not isinstance(exercise, str) or not exercise.strip():
        return None, "Field 'exercise_type' is required."
    today = payload.get("today_session")
    if not isinstance(today, dict):
        return None, "Field 'today_session' must be a JSON object."
    return payload, None


def generate_coach_feedback(payload: dict[str, Any]) -> dict[str, Any]:
    """
    Generate structured 4-field AI coaching feedback using Gemini when configured,
    falling back gracefully without raising unhandled server errors.
    """
    api_key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    model = (os.environ.get("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL

    if not api_key:
        return _build_fallback_feedback(
            payload,
            notice="GEMINI_API_KEY is not configured; returning local coaching summary.",
        )

    prompt = _build_prompt(payload)
    try:
        with ThreadPoolExecutor(max_workers=1) as pool:
            future = pool.submit(_call_gemini, prompt, api_key, model)
            raw_text = future.result(timeout=REQUEST_TIMEOUT_SECONDS)
    except ImportError:
        return _build_fallback_feedback(
            payload,
            notice="google-genai SDK is not installed; returning local coaching summary.",
        )
    except FuturesTimeoutError:
        return _build_fallback_feedback(
            payload,
            notice="AI coach request timed out; returning local coaching summary.",
        )
    except Exception as exc:
        err_name = type(exc).__name__
        return _build_fallback_feedback(
            payload,
            notice=f"AI coach temporarily unavailable ({err_name}); returning local coaching summary.",
        )

    parsed = _extract_json_object(raw_text)
    if not parsed:
        return _build_fallback_feedback(
            payload,
            notice="AI coach returned an unexpected response format; returning local coaching summary.",
        )

    return {
        **parsed,
        "fallback": False,
        "model": model,
    }
