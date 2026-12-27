"""ORM models for fitness workouts, nutrition logs, and daily biometrics (sleep, water)."""

from __future__ import annotations

from datetime import date
from typing import Optional

from sqlalchemy import Boolean, Date, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin


class WorkoutLog(TimestampMixin, Base):
    """Physical training, mobility, or active recovery session."""

    __tablename__ = "workout_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    log_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    workout_type: Mapped[str] = mapped_column(
        String(24),
        default="strength",
        nullable=False,
    )  # strength | cardio | mobility | walk | hiit | rest
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    intensity: Mapped[str] = mapped_column(
        String(16),
        default="moderate",
        nullable=False,
    )  # low | moderate | high
    calories_burned: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    perceived_exertion: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # RPE 1..10
    exercises_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class NutritionLog(TimestampMixin, Base):
    """Meal, snack, or supplement entry with optional macro tracking."""

    __tablename__ = "nutrition_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    log_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    meal_type: Mapped[str] = mapped_column(
        String(24),
        default="lunch",
        nullable=False,
    )  # breakfast | lunch | dinner | snack | supplement
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    calories: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    protein_g: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    carbs_g: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    fat_g: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    quality_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1..5
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class DailyBiometric(TimestampMixin, Base):
    """One-per-day snapshot of sleep, hydration, steps, weight, and evening wind-down."""

    __tablename__ = "daily_biometrics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    log_date: Mapped[date] = mapped_column(Date, unique=True, index=True, nullable=False)
    sleep_hours: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    sleep_quality: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1..5
    bed_time: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)  # HH:MM
    wake_time: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)  # HH:MM
    water_ml: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    steps: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    weight_kg: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    caffeine_mg: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    screen_free_evening: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
