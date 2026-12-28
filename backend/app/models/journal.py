"""ORM models for mental check-ins, social/hobby plans, and calm journaling (Modül 14–16)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, utc_now


class MoodEntry(TimestampMixin, Base):
    """Daily or point-in-time mental check-in tracking mood, tag, stress, and positive anchor."""

    __tablename__ = "mood_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    entry_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    mood_score: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..5
    energy_score: Mapped[int] = mapped_column(Integer, default=3, nullable=False)  # 1..5
    stress_score: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..5
    clarity_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1..5
    mood_tag: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    good_thing_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    emotion_tags: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    trigger_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    coping_action: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)


class SocialEvent(TimestampMixin, Base):
    """Social meetups, creative hobby sessions, and post-exam rest plans (Modül 15)."""

    __tablename__ = "social_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    event_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    category: Mapped[str] = mapped_column(
        String(24),
        default="friends",
        index=True,
        nullable=False,
    )  # friends | hobby | rest
    is_post_exam: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)


class JournalEntry(TimestampMixin, Base):
    """Reflective journal entry (Daily, Brain Dump, Weekly Review — Modül 16)."""

    __tablename__ = "journal_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    entry_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    entry_type: Mapped[str] = mapped_column(
        String(32),
        default="daily",
        index=True,
        nullable=False,
    )  # daily | brain_dump | weekly_review | morning_checkin | evening_review | reset_reflection | gratitude
    title: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    gratitude_items: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    win_of_day: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    tomorrow_intention: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    is_pinned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
