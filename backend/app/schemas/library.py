"""Pydantic v2 schemas for Personal Library / Book Tracker (v3.0)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.phase import ORMModel

BookStatus = Literal["reading", "want_to_read", "finished", "paused"]


class BookBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=220)
    author: Optional[str] = Field(default=None, max_length=160)
    status: BookStatus = "want_to_read"
    total_pages: int = Field(default=0, ge=0, le=50000)
    current_page: int = Field(default=0, ge=0, le=50000)
    rating: Optional[int] = Field(default=None, ge=1, le=5)
    cover_url: Optional[str] = Field(default=None, max_length=500)
    spine_color: str = Field(default="#8B5CF6", max_length=24)
    category: Optional[str] = Field(default=None, max_length=80)
    favorite_quote: Optional[str] = None
    notes: Optional[str] = None
    started_at: Optional[date] = None
    finished_at: Optional[date] = None


class BookCreate(BookBase):
    pass


class BookUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=220)
    author: Optional[str] = Field(default=None, max_length=160)
    status: Optional[BookStatus] = None
    total_pages: Optional[int] = Field(default=None, ge=0, le=50000)
    current_page: Optional[int] = Field(default=None, ge=0, le=50000)
    rating: Optional[int] = Field(default=None, ge=1, le=5)
    cover_url: Optional[str] = Field(default=None, max_length=500)
    spine_color: Optional[str] = Field(default=None, max_length=24)
    category: Optional[str] = Field(default=None, max_length=80)
    favorite_quote: Optional[str] = None
    notes: Optional[str] = None
    started_at: Optional[date] = None
    finished_at: Optional[date] = None


class BookRead(ORMModel, BookBase):
    id: int
    created_at: datetime
    updated_at: datetime
