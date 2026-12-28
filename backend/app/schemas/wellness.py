"""Pydantic v2 schemas for Weekly Workouts (Modül 10–11), Nutrition (Modül 12), and Sleep/Biometrics (Modül 13)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.phase import ORMModel

WorkoutType = Literal[
    "full_body",
    "strength",
    "metcon",
    "punching_bag",
    "cardio",
    "walk",
    "mobility",
    "flexibility",
    "hiit",
    "rest",
]
WorkoutIntensity = Literal["low", "moderate", "high"]
MealType = Literal["breakfast", "lunch", "dinner", "snack", "supplement"]


# ---------------------------------------------------------------------------
# Modül 10 & 11: Workouts & Performance Logbook
# ---------------------------------------------------------------------------
class WorkoutLogBase(BaseModel):
    log_date: date
    scheduled_date: Optional[date] = None
    plan_day: Optional[str] = Field(default=None, max_length=16)
    template_key: Optional[str] = Field(default=None, max_length=32)
    is_completed: bool = False
    title: str = Field(..., min_length=1, max_length=160)
    workout_type: WorkoutType = "full_body"
    duration_minutes: int = Field(default=45, ge=5, le=480)
    intensity: WorkoutIntensity = "moderate"
    calories_burned: Optional[int] = Field(default=None, ge=0, le=5000)
    perceived_exertion: Optional[int] = Field(default=None, ge=1, le=10)
    exercises_json: Optional[str] = None
    notes: Optional[str] = None


class WorkoutLogCreate(BaseModel):
    log_date: Optional[date] = None
    scheduled_date: Optional[date] = None
    plan_day: Optional[str] = Field(default=None, max_length=16)
    template_key: Optional[str] = Field(default=None, max_length=32)
    is_completed: bool = False
    title: str = Field(..., min_length=1, max_length=160)
    workout_type: WorkoutType = "full_body"
    duration_minutes: int = Field(default=45, ge=5, le=480)
    intensity: WorkoutIntensity = "moderate"
    calories_burned: Optional[int] = Field(default=None, ge=0, le=5000)
    perceived_exertion: Optional[int] = Field(default=None, ge=1, le=10)
    exercises_json: Optional[str] = None
    notes: Optional[str] = None


class WorkoutLogUpdate(BaseModel):
    log_date: Optional[date] = None
    scheduled_date: Optional[date] = None
    plan_day: Optional[str] = Field(default=None, max_length=16)
    is_completed: Optional[bool] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    workout_type: Optional[WorkoutType] = None
    duration_minutes: Optional[int] = Field(default=None, ge=5, le=480)
    intensity: Optional[WorkoutIntensity] = None
    calories_burned: Optional[int] = Field(default=None, ge=0, le=5000)
    perceived_exertion: Optional[int] = Field(default=None, ge=1, le=10)
    exercises_json: Optional[str] = None
    notes: Optional[str] = None


class WorkoutLogRead(ORMModel, WorkoutLogBase):
    id: int
    created_at: datetime
    updated_at: datetime


class WorkoutDaySlot(BaseModel):
    date: date
    day_short: str
    day_name: str
    day_number: int
    is_today: bool
    is_default_training_day: bool
    workouts: list[WorkoutLogRead] = Field(default_factory=list)


class WorkoutWeekResponse(BaseModel):
    start_date: date
    end_date: date
    planned_count: int
    completed_count: int
    total_minutes: int
    days: list[WorkoutDaySlot]


class WorkoutGenerateResponse(BaseModel):
    start_date: date
    end_date: date
    created_count: int
    skipped_count: int
    workouts: list[WorkoutLogRead]
    message: str


class WorkoutTypeBreakdown(BaseModel):
    workout_type: str
    label: str
    count: int
    total_minutes: int


class WorkoutStatsResponse(BaseModel):
    period_days: int
    completed_count: int
    planned_count: int
    total_minutes: int
    avg_rpe: Optional[float] = None
    by_type: list[WorkoutTypeBreakdown]
    recent_logs: list[WorkoutLogRead]


# ---------------------------------------------------------------------------
# Modül 12: Nutrition & Hydration
# ---------------------------------------------------------------------------
class NutritionLogBase(BaseModel):
    log_date: date
    meal_type: MealType = "lunch"
    title: str = Field(..., min_length=1, max_length=160)
    protein_focus: bool = False
    veggie_focus: bool = False
    calories: Optional[int] = Field(default=None, ge=0, le=5000)
    protein_g: Optional[float] = Field(default=None, ge=0.0, le=400.0)
    carbs_g: Optional[float] = Field(default=None, ge=0.0, le=800.0)
    fat_g: Optional[float] = Field(default=None, ge=0.0, le=300.0)
    quality_score: Optional[int] = Field(default=None, ge=1, le=5)
    notes: Optional[str] = None


class NutritionLogCreate(BaseModel):
    id: Optional[int] = None
    log_date: Optional[date] = None
    meal_type: MealType = "lunch"
    title: Optional[str] = Field(default=None, max_length=160)
    protein_focus: bool = False
    veggie_focus: bool = False
    calories: Optional[int] = Field(default=None, ge=0, le=5000)
    protein_g: Optional[float] = Field(default=None, ge=0.0, le=400.0)
    carbs_g: Optional[float] = Field(default=None, ge=0.0, le=800.0)
    fat_g: Optional[float] = Field(default=None, ge=0.0, le=300.0)
    quality_score: Optional[int] = Field(default=None, ge=1, le=5)
    notes: Optional[str] = None


class NutritionLogRead(ORMModel, NutritionLogBase):
    id: int
    created_at: datetime
    updated_at: datetime


class NutritionDayResponse(BaseModel):
    target_date: date
    water_ml: int
    target_water_ml: int
    hydration_percent: int
    protein_meals_count: int
    veggie_meals_count: int
    meals: list[NutritionLogRead]


class NutritionWeeklyDay(BaseModel):
    date: date
    day_short: str
    day_number: int
    is_today: bool
    water_ml: int
    target_water_ml: int
    hydration_ok: bool
    meals_count: int
    protein_focus: bool
    veggie_focus: bool


class NutritionSummaryResponse(BaseModel):
    start_date: date
    end_date: date
    target_water_ml: int
    avg_water_ml: int
    hydration_ok_days: int
    protein_focus_days: int
    veggie_focus_days: int
    days: list[NutritionWeeklyDay]


# ---------------------------------------------------------------------------
# Modül 13: Sleep & Energy Biometrics
# ---------------------------------------------------------------------------
class DailyBiometricBase(BaseModel):
    log_date: date
    sleep_hours: Optional[float] = Field(default=None, ge=0.0, le=24.0)
    sleep_quality: Optional[int] = Field(default=None, ge=1, le=5)
    energy_level: Optional[int] = Field(default=None, ge=1, le=5)
    sleep_time: Optional[str] = Field(default=None, max_length=8)
    bed_time: Optional[str] = Field(default=None, max_length=8)
    wake_time: Optional[str] = Field(default=None, max_length=8)
    water_ml: int = Field(default=0, ge=0, le=12000)
    steps: Optional[int] = Field(default=None, ge=0, le=100000)
    weight_kg: Optional[float] = Field(default=None, ge=20.0, le=300.0)
    caffeine_mg: Optional[int] = Field(default=None, ge=0, le=2000)
    screen_free_evening: bool = False
    notes: Optional[str] = None


class DailyBiometricCreate(DailyBiometricBase):
    pass


class DailyBiometricUpsert(BaseModel):
    sleep_hours: Optional[float] = Field(default=None, ge=0.0, le=24.0)
    sleep_quality: Optional[int] = Field(default=None, ge=1, le=5)
    energy_level: Optional[int] = Field(default=None, ge=1, le=5)
    sleep_time: Optional[str] = Field(default=None, max_length=8)
    bed_time: Optional[str] = Field(default=None, max_length=8)
    wake_time: Optional[str] = Field(default=None, max_length=8)
    water_ml: Optional[int] = Field(default=None, ge=0, le=12000)
    steps: Optional[int] = Field(default=None, ge=0, le=100000)
    weight_kg: Optional[float] = Field(default=None, ge=20.0, le=300.0)
    caffeine_mg: Optional[int] = Field(default=None, ge=0, le=2000)
    screen_free_evening: Optional[bool] = None
    notes: Optional[str] = None


class DailyBiometricRead(ORMModel, DailyBiometricBase):
    id: int
    created_at: datetime
    updated_at: datetime


class BiometricTrendPoint(BaseModel):
    date: date
    day_short: str
    day_number: int
    sleep_hours: Optional[float] = None
    sleep_quality: Optional[int] = None
    energy_level: Optional[int] = None
    water_ml: int = 0


class BiometricTrendResponse(BaseModel):
    days_count: int
    start_date: date
    end_date: date
    target_sleep_hours: float
    avg_sleep_hours: Optional[float] = None
    avg_sleep_quality: Optional[float] = None
    avg_energy_level: Optional[float] = None
    points: list[BiometricTrendPoint]
