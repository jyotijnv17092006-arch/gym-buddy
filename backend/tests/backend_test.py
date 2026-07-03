"""Gym Buddy backend integration tests"""
import os
import pytest
import requests

BASE_URL = "https://gym-buddy-294.preview.emergentagent.com"


@pytest.fixture(scope="session")
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def profile_id(api):
    payload = {
        "name": "TEST_User",
        "age": 28,
        "gender": "male",
        "height_cm": 175.0,
        "weight_kg": 78.0,
        "goal": "muscle_gain",
        "activity_level": "moderate",
        "diet_pref": "omnivore",
    }
    r = api.post(f"{BASE_URL}/api/user/profile", json=payload, timeout=30)
    assert r.status_code == 200, r.text
    data = r.json()
    assert "id" in data and data["name"] == "TEST_User"
    return data["id"]


# ---------- Profile ----------
class TestProfile:
    def test_create_profile(self, profile_id):
        assert isinstance(profile_id, str) and len(profile_id) > 8

    def test_get_profile(self, api, profile_id):
        r = api.get(f"{BASE_URL}/api/user/profile/{profile_id}", timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["id"] == profile_id
        assert d["age"] == 28
        assert d["goal"] == "muscle_gain"

    def test_get_profile_404(self, api):
        r = api.get(f"{BASE_URL}/api/user/profile/does-not-exist", timeout=30)
        assert r.status_code == 404

    def test_metrics(self, api, profile_id):
        r = api.get(f"{BASE_URL}/api/user/metrics/{profile_id}", timeout=30)
        assert r.status_code == 200
        d = r.json()
        for k in ("bmi", "bmr", "tdee", "target_calories"):
            assert k in d
        assert d["target_calories"] > 0


# ---------- Plan generation (AI) ----------
class TestPlan:
    def test_generate_plan(self, api, profile_id):
        r = api.post(f"{BASE_URL}/api/plan/generate", json={"user_id": profile_id}, timeout=120)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "workout_plan" in d and "diet_plan" in d
        days = d["workout_plan"].get("days", [])
        assert len(days) == 7, f"expected 7 days, got {len(days)}"
        for day in days:
            assert "day" in day and "focus" in day and "is_rest" in day
            assert isinstance(day.get("exercises", []), list)
        meals = d["diet_plan"].get("meals", [])
        assert len(meals) >= 3
        macros = d["diet_plan"].get("macros", {})
        assert all(k in macros for k in ("protein_g", "carbs_g", "fat_g"))

    def test_get_plan(self, api, profile_id):
        r = api.get(f"{BASE_URL}/api/plan/{profile_id}", timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["user_id"] == profile_id
        assert len(d["workout_plan"]["days"]) == 7


# ---------- Daily log + streak ----------
class TestStreak:
    def test_log_daily_first_time(self, api, profile_id):
        r = api.post(f"{BASE_URL}/api/log/daily",
                     json={"user_id": profile_id, "workout_done": True, "meals_logged": False},
                     timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["streak_count"] == 1
        assert d["workout_done"] is True

    def test_log_daily_idempotent(self, api, profile_id):
        # Logging again same day should not increment streak
        r = api.post(f"{BASE_URL}/api/log/daily",
                     json={"user_id": profile_id, "workout_done": True, "meals_logged": True},
                     timeout=30)
        assert r.status_code == 200
        assert r.json()["streak_count"] == 1

    def test_streak_status(self, api, profile_id):
        r = api.get(f"{BASE_URL}/api/streak/status/{profile_id}", timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["streak_count"] >= 1
        assert isinstance(d["freeze_available"], bool)
        assert isinstance(d["week"], list) and len(d["week"]) == 7
        for entry in d["week"]:
            assert "date" in entry and "day" in entry and "completed" in entry
        # Today should be completed
        assert d["week"][-1]["completed"] is True

    def test_history(self, api, profile_id):
        r = api.get(f"{BASE_URL}/api/log/history/{profile_id}", timeout=30)
        assert r.status_code == 200
        assert isinstance(r.json().get("logs"), list)


# ---------- Weight ----------
class TestWeight:
    def test_log_weight(self, api, profile_id):
        r = api.post(f"{BASE_URL}/api/weight",
                     json={"user_id": profile_id, "weight_kg": 77.5}, timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["weight_kg"] == 77.5
        assert d["user_id"] == profile_id
        assert "_id" not in d

    def test_weight_history(self, api, profile_id):
        # add another entry
        api.post(f"{BASE_URL}/api/weight",
                 json={"user_id": profile_id, "weight_kg": 77.2}, timeout=30)
        r = api.get(f"{BASE_URL}/api/weight/history/{profile_id}", timeout=30)
        assert r.status_code == 200
        entries = r.json()["entries"]
        assert len(entries) >= 2
        for e in entries:
            assert "weight_kg" in e and "date" in e
            assert "_id" not in e

    def test_profile_weight_updated(self, api, profile_id):
        r = api.get(f"{BASE_URL}/api/user/profile/{profile_id}", timeout=30)
        assert r.status_code == 200
        assert r.json()["weight_kg"] == 77.2


# ---------- Error paths ----------
class TestErrors:
    def test_plan_generate_missing_user(self, api):
        r = api.post(f"{BASE_URL}/api/plan/generate", json={}, timeout=30)
        assert r.status_code == 400

    def test_plan_generate_invalid_user(self, api):
        r = api.post(f"{BASE_URL}/api/plan/generate", json={"user_id": "nope"}, timeout=30)
        assert r.status_code == 404

    def test_log_invalid_user(self, api):
        r = api.post(f"{BASE_URL}/api/log/daily",
                     json={"user_id": "nope", "workout_done": True}, timeout=30)
        assert r.status_code == 404
