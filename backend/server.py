from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import json
import re
import logging
import uuid
from pathlib import Path
from datetime import datetime, date, timedelta, timezone
from typing import List, Optional, Literal, Dict, Any
from pydantic import BaseModel, Field

from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# ---------- Models ----------
Goal = Literal["weight_loss", "muscle_gain", "maintenance"]
Activity = Literal["sedentary", "light", "moderate", "active", "very_active"]
Gender = Literal["male", "female", "other"]
Diet = Literal["omnivore", "vegetarian", "vegan", "keto", "pescatarian"]


class ProfileCreate(BaseModel):
    name: str
    age: int
    gender: Gender
    height_cm: float
    weight_kg: float
    goal: Goal
    activity_level: Activity
    diet_pref: Diet


class Profile(ProfileCreate):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    streak_count: int = 0
    freeze_used_week: str = ""  # ISO week string when last freeze used
    last_log_date: Optional[str] = None  # YYYY-MM-DD


class DailyLogInput(BaseModel):
    user_id: str
    workout_done: bool = False
    meals_logged: bool = False
    notes: Optional[str] = None


class WeightEntry(BaseModel):
    user_id: str
    weight_kg: float


# ---------- Helpers ----------
def _bmr(profile: dict) -> float:
    # Mifflin-St Jeor
    w = profile["weight_kg"]
    h = profile["height_cm"]
    a = profile["age"]
    g = profile["gender"]
    if g == "male":
        return 10 * w + 6.25 * h - 5 * a + 5
    if g == "female":
        return 10 * w + 6.25 * h - 5 * a - 161
    return 10 * w + 6.25 * h - 5 * a - 78


def _tdee(profile: dict) -> float:
    factor = {
        "sedentary": 1.2,
        "light": 1.375,
        "moderate": 1.55,
        "active": 1.725,
        "very_active": 1.9,
    }[profile["activity_level"]]
    return _bmr(profile) * factor


def _bmi(profile: dict) -> float:
    h_m = profile["height_cm"] / 100.0
    return profile["weight_kg"] / (h_m * h_m)


def _target_calories(profile: dict) -> int:
    tdee = _tdee(profile)
    goal = profile["goal"]
    if goal == "weight_loss":
        return int(tdee - 500)
    if goal == "muscle_gain":
        return int(tdee + 300)
    return int(tdee)


def _iso_week(d: date) -> str:
    y, w, _ = d.isocalendar()
    return f"{y}-W{w:02d}"


def _extract_json(text: str) -> dict:
    # Strip code fences and pull first JSON object
    cleaned = re.sub(r"```(?:json)?", "", text, flags=re.IGNORECASE).replace("```", "").strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("No JSON in response")
    return json.loads(cleaned[start : end + 1])


# ---------- Endpoints ----------
@api_router.get("/")
async def root():
    return {"message": "Gym Buddy API"}


@api_router.post("/user/profile", response_model=Profile)
async def create_profile(payload: ProfileCreate):
    profile = Profile(**payload.dict())
    await db.profiles.insert_one(profile.dict())
    return profile


@api_router.get("/user/profile/{user_id}", response_model=Profile)
async def get_profile(user_id: str):
    doc = await db.profiles.find_one({"id": user_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Profile not found")
    return Profile(**doc)


@api_router.put("/user/profile/{user_id}", response_model=Profile)
async def update_profile(user_id: str, payload: ProfileCreate):
    result = await db.profiles.update_one(
        {"id": user_id}, {"$set": payload.dict()}
    )
    if result.matched_count == 0:
        raise HTTPException(404, "Profile not found")
    doc = await db.profiles.find_one({"id": user_id}, {"_id": 0})
    return Profile(**doc)


@api_router.get("/user/metrics/{user_id}")
async def get_metrics(user_id: str):
    doc = await db.profiles.find_one({"id": user_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Profile not found")
    return {
        "bmi": round(_bmi(doc), 1),
        "bmr": round(_bmr(doc)),
        "tdee": round(_tdee(doc)),
        "target_calories": _target_calories(doc),
    }


@api_router.post("/plan/generate")
async def generate_plan(body: Dict[str, str]):
    user_id = body.get("user_id")
    if not user_id:
        raise HTTPException(400, "user_id required")
    profile = await db.profiles.find_one({"id": user_id}, {"_id": 0})
    if not profile:
        raise HTTPException(404, "Profile not found")

    bmi = round(_bmi(profile), 1)
    bmr = round(_bmr(profile))
    tdee = round(_tdee(profile))
    target_cal = _target_calories(profile)
    # Macro split by goal
    if profile["goal"] == "muscle_gain":
        p_ratio, c_ratio, f_ratio = 0.30, 0.45, 0.25
    elif profile["goal"] == "weight_loss":
        p_ratio, c_ratio, f_ratio = 0.35, 0.35, 0.30
    else:
        p_ratio, c_ratio, f_ratio = 0.25, 0.50, 0.25
    protein_g = int((target_cal * p_ratio) / 4)
    carbs_g = int((target_cal * c_ratio) / 4)
    fat_g = int((target_cal * f_ratio) / 9)

    system = (
        "You are a certified fitness coach and dietitian. "
        "You produce STRICT JSON only, no prose, no markdown, no code fences."
    )

    prompt = f"""
Generate a personalized 7-day workout plan and a full-day diet plan for this user.

USER METRICS:
- Name: {profile['name']}
- Age: {profile['age']}
- Gender: {profile['gender']}
- Height: {profile['height_cm']} cm
- Weight: {profile['weight_kg']} kg
- BMI: {bmi}
- BMR: {bmr} kcal
- TDEE: {tdee} kcal
- Goal: {profile['goal']}
- Activity level: {profile['activity_level']}
- Dietary preference: {profile['diet_pref']}
- Daily calorie target: {target_cal} kcal
- Daily macros target: protein {protein_g}g, carbs {carbs_g}g, fat {fat_g}g

Return ONLY valid JSON with this exact shape (no extra keys):
{{
  "workout_plan": {{
    "summary": "one line summary",
    "days": [
      {{
        "day": "Monday",
        "focus": "Upper Body Push",
        "is_rest": false,
        "duration_min": 45,
        "exercises": [
          {{"name": "Bench Press", "sets": 4, "reps": "8-10", "rest_sec": 90}}
        ]
      }}
    ]
  }},
  "diet_plan": {{
    "target_calories": {target_cal},
    "macros": {{"protein_g": {protein_g}, "carbs_g": {carbs_g}, "fat_g": {fat_g}}},
    "meals": [
      {{"name": "Breakfast", "items": ["oatmeal with berries"], "calories": 400, "protein_g": 20, "carbs_g": 60, "fat_g": 10}}
    ]
  }}
}}

Include exactly 7 days (Mon-Sun) with 1-2 rest days appropriate to the goal.
For rest days set is_rest=true and exercises=[].
Include 4 meals: Breakfast, Lunch, Snack, Dinner. Meal items must respect '{profile['diet_pref']}' preference.
""".strip()

    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"plan-{user_id}-{uuid.uuid4()}",
            system_message=system,
        ).with_model("openai", "gpt-4o")

        response = await chat.send_message(UserMessage(text=prompt))
        text = response if isinstance(response, str) else str(response)
        plan_json = _extract_json(text)
    except Exception as e:
        logger.error(f"LLM plan generation failed: {e}")
        raise HTTPException(500, f"Plan generation failed: {str(e)}")

    plan_doc = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "metrics": {"bmi": bmi, "bmr": bmr, "tdee": tdee, "target_calories": target_cal},
        "workout_plan": plan_json.get("workout_plan", {}),
        "diet_plan": plan_json.get("diet_plan", {}),
    }
    # Replace existing plan for this user
    await db.plans.delete_many({"user_id": user_id})
    await db.plans.insert_one(dict(plan_doc))
    plan_doc.pop("_id", None)
    return plan_doc


@api_router.get("/plan/{user_id}")
async def get_plan(user_id: str):
    doc = await db.plans.find_one({"user_id": user_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "No plan yet")
    return doc


@api_router.post("/log/daily")
async def log_daily(payload: DailyLogInput):
    profile = await db.profiles.find_one({"id": payload.user_id}, {"_id": 0})
    if not profile:
        raise HTTPException(404, "Profile not found")

    today = date.today()
    today_str = today.isoformat()

    # Upsert today's log
    existing = await db.daily_logs.find_one(
        {"user_id": payload.user_id, "date": today_str}, {"_id": 0}
    )
    if existing:
        await db.daily_logs.update_one(
            {"user_id": payload.user_id, "date": today_str},
            {"$set": {
                "workout_done": payload.workout_done or existing.get("workout_done", False),
                "meals_logged": payload.meals_logged or existing.get("meals_logged", False),
                "notes": payload.notes,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }},
        )
    else:
        await db.daily_logs.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": payload.user_id,
            "date": today_str,
            "workout_done": payload.workout_done,
            "meals_logged": payload.meals_logged,
            "notes": payload.notes,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    # Recalculate streak
    counts_today = payload.workout_done or payload.meals_logged or (
        existing and (existing.get("workout_done") or existing.get("meals_logged"))
    )

    streak = profile.get("streak_count", 0) or 0
    last_log_date = profile.get("last_log_date")
    freeze_used_week = profile.get("freeze_used_week", "") or ""
    this_week = _iso_week(today)

    if counts_today:
        if last_log_date == today_str:
            # already counted today
            pass
        elif last_log_date is None:
            streak = 1
        else:
            last_d = date.fromisoformat(last_log_date)
            diff = (today - last_d).days
            if diff == 1:
                streak += 1
            elif diff == 2 and freeze_used_week != this_week:
                # Auto-use one freeze this week
                streak += 1
                freeze_used_week = this_week
            else:
                streak = 1

        await db.profiles.update_one(
            {"id": payload.user_id},
            {"$set": {
                "streak_count": streak,
                "last_log_date": today_str,
                "freeze_used_week": freeze_used_week,
            }},
        )

    return {
        "date": today_str,
        "workout_done": payload.workout_done,
        "meals_logged": payload.meals_logged,
        "streak_count": streak,
        "freeze_used_this_week": freeze_used_week == this_week,
    }


@api_router.get("/log/history/{user_id}")
async def get_history(user_id: str, days: int = 30):
    since = (date.today() - timedelta(days=days)).isoformat()
    logs = await db.daily_logs.find(
        {"user_id": user_id, "date": {"$gte": since}}, {"_id": 0}
    ).sort("date", -1).to_list(200)
    return {"logs": logs}


@api_router.get("/streak/status/{user_id}")
async def streak_status(user_id: str):
    profile = await db.profiles.find_one({"id": user_id}, {"_id": 0})
    if not profile:
        raise HTTPException(404, "Profile not found")

    today = date.today()
    this_week = _iso_week(today)

    # Build last 7 days log presence
    week_days = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        d_str = d.isoformat()
        log = await db.daily_logs.find_one(
            {"user_id": user_id, "date": d_str}, {"_id": 0}
        )
        completed = bool(log and (log.get("workout_done") or log.get("meals_logged")))
        week_days.append({"date": d_str, "day": d.strftime("%a"), "completed": completed})

    # Check if streak is stale
    streak = profile.get("streak_count", 0) or 0
    last_log_date = profile.get("last_log_date")
    if last_log_date:
        last_d = date.fromisoformat(last_log_date)
        diff = (today - last_d).days
        if diff > 2:
            streak = 0
            await db.profiles.update_one(
                {"id": user_id}, {"$set": {"streak_count": 0}}
            )

    return {
        "streak_count": streak,
        "freeze_available": profile.get("freeze_used_week", "") != this_week,
        "week": week_days,
        "last_log_date": last_log_date,
    }


@api_router.post("/weight")
async def log_weight(payload: WeightEntry):
    profile = await db.profiles.find_one({"id": payload.user_id}, {"_id": 0})
    if not profile:
        raise HTTPException(404, "Profile not found")
    entry = {
        "id": str(uuid.uuid4()),
        "user_id": payload.user_id,
        "weight_kg": payload.weight_kg,
        "date": date.today().isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.weight_entries.insert_one(dict(entry))
    # Also update current weight on profile
    await db.profiles.update_one(
        {"id": payload.user_id}, {"$set": {"weight_kg": payload.weight_kg}}
    )
    entry.pop("_id", None)
    return entry


@api_router.get("/weight/history/{user_id}")
async def weight_history(user_id: str):
    entries = await db.weight_entries.find(
        {"user_id": user_id}, {"_id": 0}
    ).sort("created_at", 1).to_list(500)
    return {"entries": entries}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
