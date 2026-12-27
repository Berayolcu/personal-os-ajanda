"""ORM models for life phases and milestones (Reset, Büt Sprint, Dönem Dengesi)."""

from __future__ import annotations

from datetime import date, datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.academic import Course
    from app.models.task import Habit, Task


class Phase(TimestampMixin, Base):
    """Represents a high-level personal period/mode (e.g. Resetlenme, Büt Sprinti)."""

    __tablename__ = "phases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    code: Mapped[str] = mapped_column(String(32), nullable=False, default="RESET")
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    color_token: Mapped[str] = mapped_column(String(32), nullable=False, default="sage")
    icon: Mapped[str] = mapped_column(String(32), nullable=False, default="compass")

    start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Phase-level daily targets used across Dashboard & Wellness/Academic modules
    target_focus_hours_daily: Mapped[float] = mapped_column(Float, default=4.0, nullable=False)
    target_sleep_hours: Mapped[float] = mapped_column(Float, default=7.5, nullable=False)
    target_water_ml: Mapped[int] = mapped_column(Integer, default=2500, nullable=False)
    target_calories: Mapped[int] = mapped_column(Integer, default=2200, nullable=False)

    milestones: Mapped[list["PhaseMilestone"]] = relationship(
        "PhaseMilestone",
        back_populates="phase",
        cascade="all, delete-orphan",
        order_by="PhaseMilestone.due_date",
    )
    tasks: Mapped[list["Task"]] = relationship("Task", back_populates="phase")
    habits: Mapped[list["Habit"]] = relationship("Habit", back_populates="phase")
    courses: Mapped[list["Course"]] = relationship("Course", back_populates="phase")


class PhaseMilestone(TimestampMixin, Base):
    """Key checkpoint or deliverable inside a phase."""

    __tablename__ = "phase_milestones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    phase_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("phases.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    due_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    phase: Mapped["Phase"] = relationship("Phase", back_populates="milestones")
