"""Pydantic v2 schemas for Phase and PhaseMilestone (Modül 5)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class ORMModel(BaseModel):
    """Base Pydantic v2 model configured for SQLAlchemy ORM objects."""

    model_config = ConfigDict(from_attributes=True)


class PhaseMilestoneBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    due_date: Optional[date] = None
    is_completed: bool = False
    notes: Optional[str] = None


class PhaseMilestoneCreate(PhaseMilestoneBase):
    pass


class PhaseMilestoneUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    due_date: Optional[date] = None
    is_completed: Optional[bool] = None
    notes: Optional[str] = None


class PhaseMilestoneRead(ORMModel, PhaseMilestoneBase):
    id: int
    phase_id: int
    completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class PhaseBase(BaseModel):
    slug: Optional[str] = Field(default=None, min_length=2, max_length=64)
    code: str = Field(default="RESET", min_length=2, max_length=32)
    name: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = None
    color_token: str = Field(default="sage", max_length=32)
    icon: str = Field(default="compass", max_length=32)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    is_active: bool = False
    sort_order: int = 0
    target_focus_hours_daily: float = Field(default=4.0, ge=0.0, le=16.0)
    target_sleep_hours: float = Field(default=7.5, ge=4.0, le=12.0)
    target_water_ml: int = Field(default=2500, ge=500, le=8000)
    target_calories: int = Field(default=2200, ge=1000, le=6000)


class PhaseCreate(PhaseBase):
    pass


class PhaseUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    code: Optional[str] = Field(default=None, min_length=2, max_length=32)
    description: Optional[str] = None
    color_token: Optional[str] = Field(default=None, max_length=32)
    icon: Optional[str] = Field(default=None, max_length=32)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    is_active: Optional[bool] = None
    sort_order: Optional[int] = None
    target_focus_hours_daily: Optional[float] = Field(default=None, ge=0.0, le=16.0)
    target_sleep_hours: Optional[float] = Field(default=None, ge=4.0, le=12.0)
    target_water_ml: Optional[int] = Field(default=None, ge=500, le=8000)
    target_calories: Optional[int] = Field(default=None, ge=1000, le=6000)


class PhaseRead(ORMModel):
    id: int
    slug: str
    code: str
    name: str
    description: Optional[str] = None
    color_token: str
    icon: str
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    is_active: bool
    sort_order: int
    target_focus_hours_daily: float
    target_sleep_hours: float
    target_water_ml: int
    target_calories: int
    milestones: list[PhaseMilestoneRead] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
