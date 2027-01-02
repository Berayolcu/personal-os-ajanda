"""ORM model for persisted user preferences and Smart Flex Mode thresholds (Modül 20)."""

from __future__ import annotations

from sqlalchemy import Boolean, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin


class UserPreference(TimestampMixin, Base):
    """Single-user local preferences stored cleanly in SQLite."""

    __tablename__ = "user_preferences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    daily_water_target_ml: Mapped[int] = mapped_column(Integer, default=2500, nullable=False)
    default_pomodoro_preset: Mapped[str] = mapped_column(
        String(16), default="50/10", nullable=False
    )  # 50/10 | 25/5 | 15/3
    workout_days_json: Mapped[str] = mapped_column(
        Text, default='["wed","fri","sun"]', nullable=False
    )
    flex_energy_threshold: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    flex_sleep_threshold: Mapped[float] = mapped_column(Float, default=6.0, nullable=False)
    flex_stress_threshold: Mapped[int] = mapped_column(Integer, default=4, nullable=False)
    flex_mode_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    theme_palette: Mapped[str] = mapped_column(
        String(32), default="velvet_plum", nullable=False
    )  # velvet_plum | powder_lilac | berry_cream | midnight_lavender
    sound_effects_enabled: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
