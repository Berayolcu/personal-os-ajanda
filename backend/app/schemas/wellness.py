"""Pydantic v2 schemas for WorkoutLog, NutritionLog, and DailyBiometric."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.phase import ORMModel

WorkoutType = Literal["strength", "cardio", "mobility", "walk", "hiit", "rest"]
WorkoutIntensity = Literal["low", "moderate", "high"]
MealType = Literal["breakfast", "lunch", "dinner", "snack", "supplement"]


class WorkoutLogBase(BaseModel):
    log_date: date
    title: str = Field(..., min_length=1, max_length=160)
    workout_type: WorkoutType = "strength"
    duration_minutes: int = Field(..., ge=1, le=480)
    intensity: WorkoutIntensity = "moderate"
    calories_burned: Optional[int] = Field(default=None, ge=0, le=5000)
    perceived_exertion: Optional[int] = Field(default=None, ge=1, le=10)
    exercises_json: Optional[str] = None
    notes: Optional[str] = None


class WorkoutLogCreate(WorkoutLogBase):
    pass


class WorkoutLogRead(ORMModel, WorkoutLogBase):
    id: int
    created_at: datetime
    updated_at: datetime


class NutritionLogBase(BaseModel):
    log_date: date
    meal_type: MealType = "lunch"
    title: str = Field(..., min_length=1, max_length=160)
    calories: Optional[int] = Field(default=None, ge=0, le=5000)
    protein_g: Optional[float] = Field(default=None, ge=0.0, le=400.0)
    carbs_g: Optional[float] = Field(default=None, ge=0.0, le=800.0)
    fat_g: Optional[float] = Field(default=None, ge=0.0, le=300.0)
    quality_score: Optional[int] = Field(default=None, ge=1, le=5)
    notes: Optional[str] = None


class NutritionLogCreate(NutritionLogBase):
    pass


class NutritionLogRead(ORMModel, NutritionLogBase):
    id: int
    created_at: datetime
    updated_at: datetime


class DailyBiometricBase(BaseModel):
    log_date: date
    sleep_hours: Optional[float] = Field(default=None, ge=0.0, le=24.0)
    sleep_quality: Optional[int] = Field(default=None, ge=1, le=5)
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


class DailyBiometricRead(ORMModel, DailyBiometricBase):
    id: int
    created_at: datetime
    updated_at: datetime
