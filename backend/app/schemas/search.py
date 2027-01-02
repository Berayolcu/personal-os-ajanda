"""Pydantic v2 schemas for unified Global Search across all ResetOS modules (v3.0)."""

from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field


class GlobalSearchItem(BaseModel):
    """Standardized search result entry returned by /api/v1/system/search."""

    id: int
    type: str
    type_label: str
    title: str
    subtitle: Optional[str] = None
    route: str
    date: Optional[str] = None


class GlobalSearchResponse(BaseModel):
    """Unified search response payload."""

    query: str
    total: int
    results: list[GlobalSearchItem] = Field(default_factory=list)
