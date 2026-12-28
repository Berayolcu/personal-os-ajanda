"""ORM models for fitness workouts, nutrition logs, and daily biometrics (Modül 10–13)."""

from __future__ import annotations

from datetime import date
from typing import Optional

from sqlalchemy import Boolean, Date, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin


class WorkoutLog(TimestampMixin, Base):
    """Scheduled or completed physical training, Full Body, MetCon, punching bag, or recovery session."""

    __tablename__ = "workout_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    log_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    scheduled_date: Mapped[Optional[date]] = mapped_column(Date, index=True, nullable=True)
    plan_day: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)  # wed | fri | sun | custom
    template_key: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)  # full_body_a | b | c
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)

    title: Mapped[str] = mapped_column(String(160), nullable=False)
    workout_type: Mapped[str] = mapped_column(
        String(24),
        default="full_body",
        nullable=False,
    )  # full_body | strength | metcon | punching_bag | cardio | walk | mobility | flexibility | hiit | rest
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
    """Meal, snack, or supplement entry with calm protein/veggie focus tags."""

    __tablename__ = "nutrition_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    log_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    meal_type: Mapped[str] = mapped_column(
        String(24),
        default="lunch",
        nullable=False,
    )  # breakfast | lunch | dinner | snack | supplement
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    protein_focus: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    veggie_focus: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    calories: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    protein_g: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    carbs_g: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    fat_g: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    quality_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1..5
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class DailyBiometric(TimestampMixin, Base):
    """One-per-day snapshot of sleep timing, quality, energy, hydration, and recovery."""

    __tablename__ = "daily_biometrics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    log_date: Mapped[date] = mapped_column(Date, unique=True, index=True, nullable=False)
    sleep_hours: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    sleep_quality: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1..5
    energy_level: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1..5
    sleep_time: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)  # HH:MM
    bed_time: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)  # HH:MM (legacy alias)
    wake_time: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)  # HH:MM
    water_ml: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    steps: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    weight_kg: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    caffeine_mg: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    screen_free_evening: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
