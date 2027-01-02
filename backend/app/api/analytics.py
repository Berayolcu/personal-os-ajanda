"""Analytics & Progress Visualization API router (Modül 18 + v3.0 Pixels & Postcard)."""

from __future__ import annotations

from datetime import date as DateType
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas import (
    AnalyticsSummaryResponse,
    MonthlyPostcardResponse,
    YearInPixelsResponse,
)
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


@router.get(
    "/year-in-pixels",
    response_model=YearInPixelsResponse,
    summary="Yılın Pikselleri — 365/366 günlük çok boyutlu ısı haritası",
)
def get_year_in_pixels(
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    db: Session = Depends(get_db),
) -> YearInPixelsResponse:
    return analytics_service.build_year_in_pixels(db, year=year)


@router.get(
    "/monthly-postcard",
    response_model=MonthlyPostcardResponse,
    summary="Aylık Özet Kartpostalı (Monthly Wrapped)",
)
def get_monthly_postcard(
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    db: Session = Depends(get_db),
) -> MonthlyPostcardResponse:
    return analytics_service.build_monthly_postcard(db, year=year, month=month)
