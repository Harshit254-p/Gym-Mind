from datetime import date, datetime
from typing import Literal, Any
from pydantic import BaseModel, Field

class ProfileUpdate(BaseModel):
    age: int | None = Field(None, ge=13, le=120)
    height_cm: float | None = Field(None, gt=0, le=300)
    weight_kg: float | None = Field(None, gt=0, le=700)
    activity_level: Literal["sedentary","light","moderate","active","very_active"] | None = None
    dietary_preference: str | None = Field(None, max_length=80)
    units: Literal["metric","imperial"] | None = None
    timezone: str | None = Field(None, max_length=80)
    fitness_goals: list[str] | None = None
    health_problems: list[str] | None = None
    injuries: list[str] | None = None
    physical_limitations: list[str] | None = None
    notes: str | None = Field(None, max_length=2000)
    profile_completed: bool | None = None
    preferences: dict[str, Any] | None = None
class ConsentIn(BaseModel):
    health_data: bool
    ai_processing: bool = False
    terms_version: str = Field(min_length=1, max_length=30)
class HealthAssessmentIn(BaseModel):
    recorded_on: date
    medical_conditions: list[str] = []
    injuries: list[str] = []
    limitations: list[str] = []
    medications: list[str] = []
    notes: str | None = Field(None, max_length=2000)
class GoalIn(BaseModel):
    category: Literal["weight_gain","weight_loss","muscle_gain","strength","stamina","consistency","nutrition","mobility","custom"]
    title: str = Field(min_length=1, max_length=120)
    description: str | None = None
    target_value: float | None = None
    current_value: float | None = None
    unit: str | None = None
    start_date: date
    target_date: date | None = None
    priority: int = Field(3, ge=1, le=5)
class GoalPatch(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=120)
    description: str | None = None
    target_value: float | None = None
    current_value: float | None = None
    unit: str | None = None
    target_date: date | None = None
    priority: int | None = Field(None, ge=1, le=5)
    status: Literal["active","completed","paused","archived"] | None = None
class WeightRecordIn(BaseModel):
    recorded_at: datetime
    weight_kg: float = Field(gt=0, le=700)
    body_fat_pct: float | None = Field(None, ge=0, le=100)
    measurements_cm: dict[str, float] = {}
    note: str | None = None
class StrengthRecordIn(BaseModel):
    recorded_at: datetime
    exercise: str = Field(min_length=1, max_length=100)
    weight_kg: float = Field(ge=0)
    reps: int = Field(ge=0, le=1000)
    sets: int = Field(ge=1, le=100)
    is_personal_record: bool = False
    note: str | None = None
class EnduranceRecordIn(BaseModel):
    recorded_at: datetime
    activity: str
    duration_minutes: float = Field(gt=0)
    distance_km: float | None = Field(None, ge=0)
    heart_rate_avg: int | None = Field(None, ge=30, le=250)
    note: str | None = None
class WorkoutIn(BaseModel):
    started_at: datetime
    duration_minutes: float = Field(gt=0)
    workout_type: str
    exercises: list[dict[str, Any]] = []
    perceived_effort: int | None = Field(None, ge=1, le=10)
    note: str | None = None
class NutritionIn(BaseModel):
    consumed_at: datetime
    meal_type: Literal["breakfast","lunch","dinner","snack","other"] = "other"
    foods: list[dict[str, Any]]
    calories: float | None = Field(None, ge=0)
    protein_g: float | None = Field(None, ge=0)
    carbs_g: float | None = Field(None, ge=0)
    fats_g: float | None = Field(None, ge=0)
    note: str | None = None
class SetbackIn(BaseModel):
    occurred_at: datetime
    category: str
    description: str
    impact: str | None = None
    resolved: bool = False
class AchievementIn(BaseModel):
    achieved_at: datetime
    title: str
    description: str | None = None
    category: str = "general"
class WeeklyReviewIn(BaseModel):
    week_start: date
    summary: str
    wins: list[str] = []
    challenges: list[str] = []
    next_week_focus: list[str] = []
class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=12000)
    conversation_id: str | None = None
class RecommendationIn(BaseModel):
    category: str
    title: str
    content: str
    source: str = "ai"
    expires_at: datetime | None = None
