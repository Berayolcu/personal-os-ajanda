"""Pydantic v2 schemas for Mood & Stress (M14), Social & Hobby (M15), and Journaling (M16)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.phase import ORMModel

SocialCategory = Literal["friends", "hobby", "rest"]
JournalEntryType = Literal[
    "daily",
    "brain_dump",
    "weekly_review",
    "morning_checkin",
    "evening_review",
    "reset_reflection",
    "gratitude",
]


# ---------------------------------------------------------------------------
# Modül 14: Mood & Stress
# ---------------------------------------------------------------------------
class MoodEntryBase(BaseModel):
    entry_date: date
    mood_score: int = Field(..., ge=1, le=5)
    energy_score: int = Field(default=3, ge=1, le=5)
    stress_score: int = Field(..., ge=1, le=5)
    clarity_score: Optional[int] = Field(default=None, ge=1, le=5)
    mood_tag: Optional[str] = Field(default=None, max_length=64)
    good_thing_note: Optional[str] = None
    emotion_tags: Optional[str] = Field(default=None, max_length=240)
    trigger_note: Optional[str] = None
    coping_action: Optional[str] = Field(default=None, max_length=240)


class MoodEntryCreate(MoodEntryBase):
    pass


class MoodEntryUpsert(BaseModel):
    mood_score: int = Field(..., ge=1, le=5)
    stress_level: Optional[int] = Field(default=None, ge=1, le=5)
    stress_score: Optional[int] = Field(default=None, ge=1, le=5)
    energy_score: Optional[int] = Field(default=None, ge=1, le=5)
    clarity_score: Optional[int] = Field(default=None, ge=1, le=5)
    mood_tag: Optional[str] = Field(default=None, max_length=64)
    good_thing_note: Optional[str] = None
    trigger_note: Optional[str] = None
    coping_action: Optional[str] = Field(default=None, max_length=240)


class MoodEntryRead(ORMModel, MoodEntryBase):
    id: int
    stress_level: int = 3
    recorded_at: datetime
    created_at: datetime
    updated_at: datetime


class MoodTrendPoint(BaseModel):
    date: date
    day_short: str
    day_number: int
    mood_score: Optional[int] = None
    stress_level: Optional[int] = None
    mood_tag: Optional[str] = None


class MoodHistoryResponse(BaseModel):
    days_count: int
    start_date: date
    end_date: date
    avg_mood: Optional[float] = None
    avg_stress: Optional[float] = None
    points: list[MoodTrendPoint]
    entries: list[MoodEntryRead]


# ---------------------------------------------------------------------------
# Modül 15: Social & Hobby Area
# ---------------------------------------------------------------------------
class SocialEventBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=180)
    event_date: date
    category: SocialCategory = "friends"
    is_post_exam: bool = True
    notes: Optional[str] = None
    is_completed: bool = False


class SocialEventCreate(SocialEventBase):
    pass


class SocialEventUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=180)
    event_date: Optional[date] = None
    category: Optional[SocialCategory] = None
    is_post_exam: Optional[bool] = None
    notes: Optional[str] = None
    is_completed: Optional[bool] = None


class SocialEventRead(ORMModel, SocialEventBase):
    id: int
    days_remaining: int = 0
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Modül 16: Journaling & Brain Dump
# ---------------------------------------------------------------------------
class JournalEntryBase(BaseModel):
    entry_date: date
    entry_type: JournalEntryType = "daily"
    title: Optional[str] = Field(default=None, max_length=180)
    content: str = Field(..., min_length=1)
    gratitude_items: Optional[str] = None
    win_of_day: Optional[str] = Field(default=None, max_length=240)
    tomorrow_intention: Optional[str] = Field(default=None, max_length=240)
    is_pinned: bool = False


class JournalEntryCreate(BaseModel):
    entry_date: Optional[date] = None
    entry_type: JournalEntryType = "daily"
    title: Optional[str] = Field(default=None, max_length=180)
    content: str = Field(..., min_length=1)
    gratitude_items: Optional[str] = None
    win_of_day: Optional[str] = Field(default=None, max_length=240)
    tomorrow_intention: Optional[str] = Field(default=None, max_length=240)
    is_pinned: bool = False


class JournalEntryUpdate(BaseModel):
    entry_date: Optional[date] = None
    entry_type: Optional[JournalEntryType] = None
    title: Optional[str] = Field(default=None, max_length=180)
    content: Optional[str] = Field(default=None, min_length=1)
    gratitude_items: Optional[str] = None
    win_of_day: Optional[str] = Field(default=None, max_length=240)
    tomorrow_intention: Optional[str] = Field(default=None, max_length=240)
    is_pinned: Optional[bool] = None


class JournalEntryRead(ORMModel, JournalEntryBase):
    id: int
    created_at: datetime
    updated_at: datetime
