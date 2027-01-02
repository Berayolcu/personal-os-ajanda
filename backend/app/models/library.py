"""ORM model for Personal Library / Book Tracker (v3.0)."""

from __future__ import annotations

from datetime import date
from typing import Optional

from sqlalchemy import Date, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin


class Book(TimestampMixin, Base):
    """Represents a book in the user's personal reading library."""

    __tablename__ = "books"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    author: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    status: Mapped[str] = mapped_column(
        String(24),
        default="want_to_read",
        index=True,
        nullable=False,
    )  # reading | want_to_read | finished | paused
    total_pages: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    current_page: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    rating: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1..5
    cover_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    spine_color: Mapped[str] = mapped_column(
        String(24),
        default="#8B5CF6",
        nullable=False,
    )
    category: Mapped[Optional[str]] = mapped_column(
        String(80),
        index=True,
        nullable=True,
    )
    favorite_quote: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    started_at: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    finished_at: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
