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


class BookProgressUpdate(BaseModel):
    """Hızlı sayfa ilerletme isteği (+delta_pages veya doğrudan current_page)."""

    current_page: Optional[int] = Field(default=None, ge=0, le=50000)
    delta_pages: Optional[int] = Field(default=None, ge=-50000, le=50000)
    auto_finish: bool = True


class BookRead(ORMModel, BookBase):
    id: int
    created_at: datetime
    updated_at: datetime


class BookResponse(BookRead):
    """Hesaplanmış ilerleme yüzdesi ve yeni tamamlanma bayrağı içeren kitap yanıtı."""

    progress_pct: int = 0
    just_finished: bool = False


class LibrarySummaryResponse(BaseModel):
    """Kişisel kütüphane özet metrikleri."""

    total_books: int = 0
    reading_count: int = 0
    want_to_read_count: int = 0
    finished_count: int = 0
    paused_count: int = 0
    finished_this_year: int = 0
    total_pages_read: int = 0
    quotes_count: int = 0
    current_year: int
