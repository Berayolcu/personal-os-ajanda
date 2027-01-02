"""Pomodoro & Deep Focus Study Sessions API router (Modül 8)."""

from __future__ import annotations

from datetime import date as DateType
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas import (
    StudySessionCreate,
    StudySessionRead,
    StudySessionSummaryResponse,
)
from app.services import academic_service

router = APIRouter(prefix="/academic/study-sessions", tags=["Focus & Pomodoro"])
focus_sessions_router = APIRouter(prefix="/focus", tags=["Focus & Pomodoro"])


@router.post(
    "",
    response_model=StudySessionRead,
    status_code=status.HTTP_201_CREATED,
    summary="Tamamlanan Pomodoro / derin odak oturumunu kaydet",
)
def create_study_session(
    payload: StudySessionCreate,
    db: Session = Depends(get_db),
) -> StudySessionRead:
    return academic_service.create_study_session(db, payload)


@focus_sessions_router.post(
    "/sessions",
    response_model=StudySessionRead,
    status_code=status.HTTP_201_CREATED,
    summary="Mikro-odak veya odak oturumunu odak geçmişine kaydet (v3.0)",
)
def create_focus_session_alias(
    payload: StudySessionCreate,
    db: Session = Depends(get_db),
) -> StudySessionRead:
    return academic_service.create_study_session(db, payload)


@router.get(
    "/summary",
    response_model=StudySessionSummaryResponse,
    summary="Günlük ve haftalık odak özeti ile ders bazlı dağılımı getir",
)
def get_study_sessions_summary(
    selected_date: Optional[DateType] = Query(
        default=None,
        alias="date",
        description="ISO tarih (YYYY-MM-DD). Boş bırakılırsa bugünün özeti döner.",
    ),
    db: Session = Depends(get_db),
) -> StudySessionSummaryResponse:
    target = selected_date or DateType.today()
    return academic_service.get_study_session_summary(db, target)


@router.delete(
    "/{session_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Odak oturumu kaydını sil",
)
def delete_study_session(
    session_id: int,
    db: Session = Depends(get_db),
) -> Response:
    academic_service.delete_study_session(db, session_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
