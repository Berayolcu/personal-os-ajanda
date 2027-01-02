"""Pydantic v2 schemas for local offline media upload & management (v3.0)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class MediaUploadResponse(BaseModel):
    """Response payload returned after storing a local media image."""

    filename: str
    url: str
    size_bytes: int
    content_type: str


class MediaDeleteResponse(BaseModel):
    """Response payload returned after deleting a stored local media image."""

    status: Literal["deleted"] = "deleted"
    filename: str
