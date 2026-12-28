"""Mental Reset, Mood/Stress (M14), Social/Hobby (M15), and Journal/Brain Dump (M16) API router."""

from __future__ import annotations

from datetime import date as DateType
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas import (
    JournalEntryCreate,
    JournalEntryRead,
    JournalEntryUpdate,
    MoodEntryRead,
    MoodEntryUpsert,
    MoodHistoryResponse,
    SocialEventCreate,
    SocialEventRead,
    SocialEventUpdate,
)
from app.services import journal_service

router = APIRouter(prefix="/journal", tags=["Mental Reset, Social & Journal"])


# ---------------------------------------------------------------------------
# Modül 14: Mood & Stress Tracking
# ---------------------------------------------------------------------------
@router.get(
    "/moods",
    response_model=MoodHistoryResponse,
    summary="Son N günün ruh hali ve stres kayıtlarını getir",
)
def get_moods(
    days: int = Query(default=14, ge=3, le=90),
    end_date: Optional[DateType] = Query(default=None),
    db: Session = Depends(get_db),
) -> MoodHistoryResponse:
    return journal_service.get_mood_history(db, days=days, end_date=end_date)


@router.put(
    "/moods/{target_date}",
    response_model=MoodEntryRead,
    summary="Belirli bir günün ruh hali ve stres kaydını ekle/güncelle (upsert)",
)
def upsert_mood(
    target_date: DateType,
    payload: MoodEntryUpsert,
    db: Session = Depends(get_db),
) -> MoodEntryRead:
    return journal_service.upsert_mood_for_date(db, target_date, payload)


@router.delete(
    "/moods/{mood_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Ruh hali kaydını sil",
)
def delete_mood(mood_id: int, db: Session = Depends(get_db)) -> Response:
    journal_service.delete_mood(db, mood_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Modül 15: Social & Hobby Area
# ---------------------------------------------------------------------------
@router.get(
    "/social",
    response_model=list[SocialEventRead],
    summary="Sosyal buluşmaları ve hobi planlarını listele",
)
def list_social_events(
    category: str = Query(default="all"),
    upcoming_only: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[SocialEventRead]:
    return journal_service.list_social_events(
        db, category=category, upcoming_only=upcoming_only
    )


@router.post(
    "/social",
    response_model=SocialEventRead,
    status_code=status.HTTP_201_CREATED,
    summary="Yeni sosyal buluşma veya hobi planı ekle",
)
def create_social_event(
    payload: SocialEventCreate,
    db: Session = Depends(get_db),
) -> SocialEventRead:
    return journal_service.create_social_event(db, payload)


@router.patch(
    "/social/{event_id}",
    response_model=SocialEventRead,
    summary="Sosyal/hobi etkinliğini güncelle",
)
def update_social_event(
    event_id: int,
    payload: SocialEventUpdate,
    db: Session = Depends(get_db),
) -> SocialEventRead:
    return journal_service.update_social_event(db, event_id, payload)


@router.patch(
    "/social/{event_id}/toggle",
    response_model=SocialEventRead,
    summary="Sosyal/hobi etkinliğinin tamamlanma durumunu değiştir",
)
def toggle_social_event(
    event_id: int,
    db: Session = Depends(get_db),
) -> SocialEventRead:
    return journal_service.toggle_social_event(db, event_id)


@router.delete(
    "/social/{event_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Sosyal/hobi etkinliğini sil",
)
def delete_social_event(
    event_id: int,
    db: Session = Depends(get_db),
) -> Response:
    journal_service.delete_social_event(db, event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Modül 16: Journaling & Brain Dump
# ---------------------------------------------------------------------------
@router.get(
    "/entries",
    response_model=list[JournalEntryRead],
    summary="Günlük, beyin boşaltma ve haftalık değerlendirme kayıtlarını listele",
)
def list_journal_entries(
    entry_type: str = Query(default="all"),
    limit: int = Query(default=30, ge=1, le=100),
    q: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> list[JournalEntryRead]:
    return journal_service.list_journal_entries(
        db, entry_type=entry_type, limit=limit, query_text=q
    )


@router.post(
    "/entries",
    response_model=JournalEntryRead,
    status_code=status.HTTP_201_CREATED,
    summary="Yeni günlük, beyin boşaltma veya haftalık değerlendirme kaydı oluştur",
)
def create_journal_entry(
    payload: JournalEntryCreate,
    db: Session = Depends(get_db),
) -> JournalEntryRead:
    return journal_service.create_journal_entry(db, payload)


@router.patch(
    "/entries/{entry_id}",
    response_model=JournalEntryRead,
    summary="Günlük kaydını güncelle",
)
def update_journal_entry(
    entry_id: int,
    payload: JournalEntryUpdate,
    db: Session = Depends(get_db),
) -> JournalEntryRead:
    return journal_service.update_journal_entry(db, entry_id, payload)


@router.delete(
    "/entries/{entry_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Günlük kaydını sil",
)
def delete_journal_entry(
    entry_id: int,
    db: Session = Depends(get_db),
) -> Response:
    journal_service.delete_journal_entry(db, entry_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
