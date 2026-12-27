"""Time-blocked Daily Agenda & Tasks API router (Modül 6)."""

from __future__ import annotations

from datetime import date as DateType
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas import (
    TaskBlocksResponse,
    TaskCreate,
    TaskMoveRequest,
    TaskRead,
    TaskUpdate,
)
from app.services import task_service

router = APIRouter(prefix="/tasks", tags=["Daily Agenda & Tasks"])


@router.get(
    "",
    response_model=TaskBlocksResponse,
    summary="Seçili güne ait görevleri zaman bloklarına göre getir",
)
def get_tasks_for_date(
    selected_date: Optional[DateType] = Query(
        default=None,
        alias="date",
        description="ISO tarih (YYYY-MM-DD). Boşsa bugünün görevleri döner.",
    ),
    db: Session = Depends(get_db),
) -> TaskBlocksResponse:
    target = selected_date or DateType.today()
    return task_service.list_tasks_by_blocks(db, target)


@router.post(
    "",
    response_model=TaskRead,
    status_code=status.HTTP_201_CREATED,
    summary="Yeni zaman bloklu görev oluştur",
)
def create_task(payload: TaskCreate, db: Session = Depends(get_db)) -> TaskRead:
    return task_service.create_task(db, payload)


@router.patch(
    "/{task_id}",
    response_model=TaskRead,
    summary="Görevi güncelle",
)
def update_task(
    task_id: int,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
) -> TaskRead:
    return task_service.update_task(db, task_id, payload)


@router.patch(
    "/{task_id}/move",
    response_model=TaskRead,
    summary="Görevi başka bir zaman bloğuna taşı",
)
def move_task(
    task_id: int,
    payload: TaskMoveRequest,
    db: Session = Depends(get_db),
) -> TaskRead:
    return task_service.move_task(db, task_id, payload)


@router.patch(
    "/{task_id}/toggle",
    response_model=TaskRead,
    summary="Görev tamamlanma durumunu değiştir",
)
def toggle_task(task_id: int, db: Session = Depends(get_db)) -> TaskRead:
    return task_service.toggle_task(db, task_id)


@router.delete(
    "/{task_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Görevi sil",
)
def delete_task(task_id: int, db: Session = Depends(get_db)) -> Response:
    task_service.delete_task(db, task_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
