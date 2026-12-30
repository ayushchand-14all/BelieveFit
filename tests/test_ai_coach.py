"""Unit and HTTP integration tests for ai_coach.py and POST /api/coach/feedback."""
from __future__ import annotations

import json
import os
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from unittest import mock

import ai_coach
import app as believefit_app


SAMPLE_PAYLOAD = {
    "exercise_type": "squat",
    "today_session": {
        "accuracy_score": 78,
        "reps": 12,
        "error_breakdown": [
            {"code": "squat-knees", "issue": "Knees caving inward", "count": 4, "joint": "knee"}
        ],
    },
    "recent_workouts": [
        {"exercise_type": "squat", "accuracy_score": 82, "reps": 10},
        {"exercise_type": "squat", "accuracy_score": 84, "reps": 12},
    ],
    "personal_best": {"best_score": 92, "reference_angles": {"knee": 92, "torso": 28}},
}

REQUIRED_KEYS = {"critique", "focus_drill", "next_session_target", "encouragement"}


def test_missing_api_key_returns_graceful_fallback(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    result = ai_coach.generate_coach_feedback(SAMPLE_PAYLOAD)
    assert REQUIRED_KEYS.issubset(result.keys())
    assert result["fallback"] is True
    assert "92%" in result["critique"]
    assert "78%" in result["critique"]
    assert "GEMINI_API_KEY" in result["notice"]


def test_gemini_success_returns_strict_parsed_json(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-placeholder")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-2.5-flash")
    fake_json = json.dumps(
        {
            "critique": "Today scored 78%, 14 points below your 92% PB due to knee cave.",
            "focus_drill": "Perform banded tempo squats with a 2-second pause at parallel.",
            "next_session_target": "Hit 85%+ accuracy with zero inward knee cave flags.",
            "encouragement": "Strong effort getting all 12 reps in — clean reps next set.",
        }
    )
    with mock.patch.object(ai_coach, "_call_gemini", return_value=fake_json) as mocked:
        result = ai_coach.generate_coach_feedback(SAMPLE_PAYLOAD)
    mocked.assert_called_once()
    assert result["fallback"] is False
    assert result["model"] == "gemini-2.5-flash"
    assert REQUIRED_KEYS.issubset(result.keys())
    assert "banded tempo squats" in result["focus_drill"]


def test_gemini_error_and_timeout_degrade_cleanly(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-placeholder")
    with mock.patch.object(ai_coach, "_call_gemini", side_effect=RuntimeError("quota exceeded")):
        result = ai_coach.generate_coach_feedback(SAMPLE_PAYLOAD)
    assert result["fallback"] is True
    assert REQUIRED_KEYS.issubset(result.keys())
    assert "RuntimeError" in result["notice"]

    with mock.patch.object(ai_coach, "_call_gemini", return_value="not json at all"):
        bad_format = ai_coach.generate_coach_feedback(SAMPLE_PAYLOAD)
    assert bad_format["fallback"] is True
    assert REQUIRED_KEYS.issubset(bad_format.keys())


def test_validate_coach_payload():
    ok, err = ai_coach.validate_coach_payload(SAMPLE_PAYLOAD)
    assert ok is not None and err is None

    _, err_missing_ex = ai_coach.validate_coach_payload({"today_session": {}})
    assert err_missing_ex is not None

    _, err_missing_today = ai_coach.validate_coach_payload({"exercise_type": "squat"})
    assert err_missing_today is not None


def test_http_endpoint_coach_feedback(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    server = ThreadingHTTPServer(("127.0.0.1", 0), believefit_app.GymCoachHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        # Clear rate limit bucket for localhost in case other tests ran
        with believefit_app.RATE_LIMIT_LOCK:
            believefit_app.LOGIN_ATTEMPTS.clear()

        req = urllib.request.Request(
            f"http://127.0.0.1:{port}/api/coach/feedback",
            data=json.dumps(SAMPLE_PAYLOAD).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            assert resp.status == 200
            data = json.loads(resp.read().decode("utf-8"))
        assert REQUIRED_KEYS.issubset(data.keys())
        assert data["fallback"] is True

        # Invalid payload -> 400 (never 500)
        bad_req = urllib.request.Request(
            f"http://127.0.0.1:{port}/api/coach/feedback",
            data=json.dumps({"exercise_type": ""}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            urllib.request.urlopen(bad_req, timeout=5)
            raise AssertionError("Expected HTTP 400 for invalid payload")
        except urllib.error.HTTPError as err:
            assert err.code == 400
    finally:
        server.shutdown()
        server.server_close()
