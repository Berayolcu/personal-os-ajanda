"""Unified Global Search API router across all ResetOS modules (v3.0)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.search import GlobalSearchResponse
from app.services import search_service

router = APIRouter(prefix="/system", tags=["System — Global Search"])


@router.get(
    "/search",
    response_model=GlobalSearchResponse,
    summary="Ajandadaki tüm kayıtlar arasında Türkçe uyumlu global arama yap",
)
def global_search(
    q: str = Query(
        default="",
        max_length=200,
        description="Arama sorgusu (Türkçe karakter duyarlı; boş bırakılırsa son güncellenen 5 öğe döner).",
    ),
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
) -> GlobalSearchResponse:
    """Search across phases, tasks, academic courses/topics, habits, workouts, social, journal, library, vision, and finance."""
    return search_service.search_everything(db, query=q, limit=limit)
