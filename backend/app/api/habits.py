"""Habit Tracker & Weekly Streak Matrix API router (Modül 9)."""

from __future__ import annotations

from datetime import date as DateType
from typing import Optional

from fastapi import APIRouter, Body, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas import (
    HabitCreate,
    HabitRead,
    HabitToggleRequest,
    HabitUpdate,
    HabitWeeklyMatrixResponse,
    HabitWithStatus,
    MonthlyHabitMatrixResponse,
)
from app.services import habit_service

router = APIRouter(prefix="/habits", tags=["Habits & Streaks"])


@router.get(
    "",
    response_model=list[HabitRead],
    summary="Alışkanlıkları listele",
)
def list_habits(
    include_archived: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[HabitRead]:
    return habit_service.list_habits(db, include_archived=include_archived)


@router.get(
    "/weekly",
    response_model=HabitWeeklyMatrixResponse,
    summary="Son 7 günün alışkanlık matrisi ve seri (streak) verilerini getir",
)
def get_weekly_habits(
    end_date: Optional[DateType] = Query(
        default=None,
        description="7 günlük pencerenin bitiş tarihi (YYYY-MM-DD).",
    ),
    include_archived: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> HabitWeeklyMatrixResponse:
    resolved_end = end_date or DateType.today()
    return habit_service.get_weekly_habit_matrix(
        db, resolved_end, include_archived=include_archived
    )


@router.get(
    "/monthly",
    response_model=MonthlyHabitMatrixResponse,
    summary="Seçili ayın 28–31 günlük alışkanlık nokta matrisini getir (v3.0)",
)
def get_monthly_habits(
    year: Optional[int] = Query(default=None, ge=2020, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    include_archived: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> MonthlyHabitMatrixResponse:
    today = DateType.today()
    resolved_year = year or today.year
    resolved_month = month or today.month
    return habit_service.get_monthly_habit_matrix(
        db,
        year=resolved_year,
        month=resolved_month,
        include_archived=include_archived,
    )


@router.post(
    "",
    response_model=HabitRead,
    status_code=status.HTTP_201_CREATED,
    summary="Yeni alışkanlık oluştur",
)
def create_habit(payload: HabitCreate, db: Session = Depends(get_db)) -> HabitRead:
    return habit_service.create_habit(db, payload)


@router.patch(
    "/{habit_id}",
    response_model=HabitRead,
    summary="Alışkanlığı düzenle veya arşivle",
)
def update_habit(
    habit_id: int,
    payload: HabitUpdate,
    db: Session = Depends(get_db),
) -> HabitRead:
    return habit_service.update_habit(db, habit_id, payload)


@router.delete(
    "/{habit_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Alışkanlığı kalıcı olarak sil",
)
def delete_habit(habit_id: int, db: Session = Depends(get_db)) -> Response:
    habit_service.delete_habit(db, habit_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{habit_id}/toggle",
    response_model=HabitWithStatus,
    summary="Belirli bir gün için alışkanlık durumunu aç/kapa (query veya JSON log_date)",
)
def toggle_habit_post(
    habit_id: int,
    selected_date: Optional[DateType] = Query(default=None, alias="date"),
    target_date: Optional[DateType] = Query(default=None),
    payload: Optional[HabitToggleRequest] = Body(default=None),
    db: Session = Depends(get_db),
) -> HabitWithStatus:
    body_date = payload.log_date if payload is not None else None
    day = body_date or selected_date or target_date or DateType.today()
    return habit_service.toggle_habit_for_date(db, habit_id, day)


@router.patch(
    "/{habit_id}/toggle",
    response_model=HabitWithStatus,
    summary="Belirli bir gün için alışkanlık durumunu aç/kapa (PATCH uyumluluk)",
)
def toggle_habit_patch(
    habit_id: int,
    selected_date: Optional[DateType] = Query(default=None, alias="date"),
    target_date: Optional[DateType] = Query(default=None),
    payload: Optional[HabitToggleRequest] = Body(default=None),
    db: Session = Depends(get_db),
) -> HabitWithStatus:
    body_date = payload.log_date if payload is not None else None
    day = body_date or selected_date or target_date or DateType.today()
    return habit_service.toggle_habit_for_date(db, habit_id, day)
