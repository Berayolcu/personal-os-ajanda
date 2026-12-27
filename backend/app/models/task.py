"""ORM models for daily time-blocked tasks, habits, and habit completion logs."""

from __future__ import annotations

from datetime import date, datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.academic import Course, StudySession
    from app.models.phase import Phase


class Task(TimestampMixin, Base):
    """Actionable task organized by daily time blocks and life domains."""

    __tablename__ = "tasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    phase_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("phases.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    course_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("courses.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category: Mapped[str] = mapped_column(
        String(32),
        default="personal",
        index=True,
        nullable=False,
    )  # reset | academic | fitness | nutrition | mental | social | personal
    priority: Mapped[str] = mapped_column(
        String(16),
        default="medium",
        nullable=False,
    )  # low | medium | high | urgent
    status: Mapped[str] = mapped_column(
        String(20),
        default="todo",
        index=True,
        nullable=False,
    )  # todo | in_progress | done | archived
    time_block: Mapped[str] = mapped_column(
        String(20),
        default="anytime",
        index=True,
        nullable=False,
    )  # morning | midday | afternoon | evening | anytime
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    due_date: Mapped[Optional[date]] = mapped_column(Date, index=True, nullable=True)
    scheduled_time: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)  # HH:MM
    estimated_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    energy_level: Mapped[str] = mapped_column(String(16), default="medium", nullable=False)
    is_frog: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    phase: Mapped[Optional["Phase"]] = relationship("Phase", back_populates="tasks")
    course: Mapped[Optional["Course"]] = relationship("Course", back_populates="tasks")
    study_sessions: Mapped[list["StudySession"]] = relationship(
        "StudySession",
        back_populates="task",
    )


class Habit(TimestampMixin, Base):
    """Recurring daily or weekly routine/habit tracked inside Personal OS."""

    __tablename__ = "habits"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    phase_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("phases.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    icon: Mapped[str] = mapped_column(String(32), default="sparkles", nullable=False)
    category: Mapped[str] = mapped_column(String(32), default="reset", nullable=False)
    frequency: Mapped[str] = mapped_column(String(20), default="daily", nullable=False)
    target_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    unit: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    color_token: Mapped[str] = mapped_column(String(32), default="sage", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    phase: Mapped[Optional["Phase"]] = relationship("Phase", back_populates="habits")
    logs: Mapped[list["HabitLog"]] = relationship(
        "HabitLog",
        back_populates="habit",
        cascade="all, delete-orphan",
    )


class HabitLog(TimestampMixin, Base):
    """Daily completion record for a single habit."""

    __tablename__ = "habit_logs"
    __table_args__ = (
        UniqueConstraint("habit_id", "log_date", name="uq_habit_log_habit_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    habit_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("habits.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    log_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    completed_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_completed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    note: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)

    habit: Mapped["Habit"] = relationship("Habit", back_populates="logs")
