"""ORM model for Vision Board & Yearly Aspirations (v3.0)."""

from __future__ import annotations

from typing import TYPE_CHECKING, Optional

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.phase import Phase


class VisionItem(TimestampMixin, Base):
    """Visual inspiration card and affirmation pinned to the user's Vision Board."""

    __tablename__ = "vision_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    affirmation: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category: Mapped[str] = mapped_column(
        String(32),
        default="personal",
        index=True,
        nullable=False,
    )  # career | health | travel | hobby | personal | academic
    target_year: Mapped[int] = mapped_column(
        Integer,
        default=2027,
        index=True,
        nullable=False,
    )
    image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    accent_color: Mapped[str] = mapped_column(
        String(24),
        default="#C9A25B",
        nullable=False,
    )
    phase_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("phases.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_achieved: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        index=True,
        nullable=False,
    )

    phase: Mapped[Optional["Phase"]] = relationship("Phase")
