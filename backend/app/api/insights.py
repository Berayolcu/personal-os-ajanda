"""Smart Notifications & Flex Mode Rule Engine API router (Modül 19)."""

from __future__ import annotations

from datetime import date as DateType
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas import InsightsResponse
from app.services import insights_service

router = APIRouter(prefix="/insights", tags=["Smart Insights & Flex Mode"])


@router.get(
    "/recommendations",
    response_model=InsightsResponse,
    summary="Uyku, enerji, stres, spor ve görev durumuna göre akıllı öneriler",
)
def get_recommendations(
    selected_date: Optional[DateType] = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
) -> InsightsResponse:
    return insights_service.evaluate_recommendations(
        db, selected_date or DateType.today()
    )
