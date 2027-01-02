"""Pydantic v2 schemas for Vision Board & Yearly Aspirations (v3.0)."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.phase import ORMModel

VisionCategory = Literal[
    "career",
    "health",
    "travel",
    "hobby",
    "personal",
    "academic",
]


class VisionItemBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    affirmation: Optional[str] = None
    category: VisionCategory = "personal"
    target_year: int = Field(default=2027, ge=2020, le=2100)
    image_url: Optional[str] = Field(default=None, max_length=500)
    accent_color: str = Field(default="#C9A25B", max_length=24)
    phase_id: Optional[int] = None
    sort_order: int = Field(default=0, ge=0)
    is_achieved: bool = False


class VisionItemCreate(VisionItemBase):
    pass


class VisionItemUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    affirmation: Optional[str] = None
    category: Optional[VisionCategory] = None
    target_year: Optional[int] = Field(default=None, ge=2020, le=2100)
    image_url: Optional[str] = Field(default=None, max_length=500)
    accent_color: Optional[str] = Field(default=None, max_length=24)
    phase_id: Optional[int] = None
    sort_order: Optional[int] = Field(default=None, ge=0)
    is_achieved: Optional[bool] = None


class VisionItemRead(ORMModel, VisionItemBase):
    id: int
    created_at: datetime
    updated_at: datetime
