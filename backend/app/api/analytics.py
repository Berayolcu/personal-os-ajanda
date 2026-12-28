"""Analytics & Progress Visualization API router (Modül 18)."""

from __future__ import annotations

from datetime import date as DateType
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas import AnalyticsSummaryResponse
from app.services import analytics_service

router = APIRouter(prefix="/analytics", tags=["Analytics & Progress"])


@router.get(
    "/summary",
    response_model=AnalyticsSummaryResponse,
    summary="Son 7 / 14 / 30 gün çapraz ilerleme, odak, spor, uyku ve alışkanlık analitiği",
)
def get_analytics_summary(
    days: int = Query(default=30, ge=7, le=90),
    end_date: Optional[DateType] = Query(default=None),
    db: Session = Depends(get_db),
) -> AnalyticsSummaryResponse:
    return analytics_service.build_analytics_summary(db, days=days, end_date=end_date)
