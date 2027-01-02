"""Yıllık Vizyon Panosu REST API router'ı (v3.0)."""

from __future__ import annotations

from datetime import date as DateType
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.vision import (
    VisionItemCreate,
    VisionItemResponse,
    VisionItemUpdate,
    VisionReorderRequest,
    VisionSummaryResponse,
)
from app.services import vision_service

router = APIRouter(prefix="/vision", tags=["Vision Board — Annual Collage"])


@router.get(
    "/items",
    response_model=list[VisionItemResponse],
    summary="Vizyon panosu kartlarını yıl, kategori ve duruma göre listele",
)
def list_vision_items(
    year: Optional[int] = Query(default=None, ge=2020, le=2100),
    category: Optional[str] = Query(default=None),
    achieved: Optional[bool] = Query(default=None),
    db: Session = Depends(get_db),
) -> list[VisionItemResponse]:
    return vision_service.list_vision_items(
        db,
        year=year,
        category=category,
        achieved=achieved,
    )


@router.get(
    "/summary",
    response_model=VisionSummaryResponse,
    summary="Seçili yıl için vizyon panosu özet istatistiklerini getir",
)
def get_vision_summary(
    year: Optional[int] = Query(default=None, ge=2020, le=2100),
    db: Session = Depends(get_db),
) -> VisionSummaryResponse:
    resolved_year = year or DateType.today().year
    return vision_service.get_vision_summary(db, year=resolved_year)


@router.post(
    "/items",
    response_model=VisionItemResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Yeni vizyon kartı oluştur",
)
def create_vision_item(
    payload: VisionItemCreate,
    db: Session = Depends(get_db),
) -> VisionItemResponse:
    return vision_service.create_vision_item(db, payload)


@router.put(
    "/items/{item_id}",
    response_model=VisionItemResponse,
    summary="Vizyon kartını güncelle",
)
def update_vision_item(
    item_id: int,
    payload: VisionItemUpdate,
    db: Session = Depends(get_db),
) -> VisionItemResponse:
    return vision_service.update_vision_item(db, item_id, payload)


@router.patch(
    "/items/{item_id}/toggle",
    response_model=VisionItemResponse,
    summary="Vizyon kartının gerçekleşti durumunu aç/kapa",
)
def toggle_vision_item(
    item_id: int,
    db: Session = Depends(get_db),
) -> VisionItemResponse:
    return vision_service.toggle_vision_item(db, item_id)


@router.patch(
    "/reorder",
    response_model=list[VisionItemResponse],
    summary="Sürükle-bırak vizyon kartı sırasını tek işlemde güncelle",
)
def reorder_vision_items(
    payload: VisionReorderRequest,
    db: Session = Depends(get_db),
) -> list[VisionItemResponse]:
    return vision_service.reorder_vision_items(db, payload)


@router.delete(
    "/items/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Vizyon kartını ve ilişkili yerel görselini sil",
)
def delete_vision_item(
    item_id: int,
    db: Session = Depends(get_db),
) -> Response:
    vision_service.delete_vision_item(db, item_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
