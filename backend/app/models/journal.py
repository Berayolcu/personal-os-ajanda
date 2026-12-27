"""ORM models for mental check-ins, mood tracking, and calm journaling."""

from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, utc_now


class MoodEntry(TimestampMixin, Base):
    """Point-in-time mental check-in tracking mood, energy, stress, and triggers."""

    __tablename__ = "mood_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    entry_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    mood_score: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..5
    energy_score: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..5
    stress_score: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..5
    clarity_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1..5
    emotion_tags: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    trigger_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    coping_action: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)


class JournalEntry(TimestampMixin, Base):
    """Reflective journal entry (Apple Journal inspired check-ins & reset logs)."""

    __tablename__ = "journal_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    entry_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    entry_type: Mapped[str] = mapped_column(
        String(32),
        default="reset_reflection",
        index=True,
        nullable=False,
    )  # morning_checkin | evening_review | reset_reflection | brain_dump | gratitude
    title: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    gratitude_items: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    win_of_day: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    tomorrow_intention: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    is_pinned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
