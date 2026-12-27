"""Pydantic v2 schemas for MoodEntry and JournalEntry."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.phase import ORMModel

JournalEntryType = Literal[
    "morning_checkin",
    "evening_review",
    "reset_reflection",
    "brain_dump",
    "gratitude",
]


class MoodEntryBase(BaseModel):
    entry_date: date
    mood_score: int = Field(..., ge=1, le=5)
    energy_score: int = Field(..., ge=1, le=5)
    stress_score: int = Field(..., ge=1, le=5)
    clarity_score: Optional[int] = Field(default=None, ge=1, le=5)
    emotion_tags: Optional[str] = Field(default=None, max_length=240)
    trigger_note: Optional[str] = None
    coping_action: Optional[str] = Field(default=None, max_length=240)


class MoodEntryCreate(MoodEntryBase):
    pass


class MoodEntryRead(ORMModel, MoodEntryBase):
    id: int
    recorded_at: datetime
    created_at: datetime
    updated_at: datetime


class JournalEntryBase(BaseModel):
    entry_date: date
    entry_type: JournalEntryType = "reset_reflection"
    title: Optional[str] = Field(default=None, max_length=180)
    content: str = Field(..., min_length=1)
    gratitude_items: Optional[str] = None
    win_of_day: Optional[str] = Field(default=None, max_length=240)
    tomorrow_intention: Optional[str] = Field(default=None, max_length=240)
    is_pinned: bool = False


class JournalEntryCreate(JournalEntryBase):
    pass


class JournalEntryRead(ORMModel, JournalEntryBase):
    id: int
    created_at: datetime
    updated_at: datetime
