"""System health, database init, seed, and daily overview endpoints."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Optional

from fastapi import APIRouter, Body, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import engine, get_db, init_db
from app.schemas import (
    BotanicalStatusResponse,
    HealthResponse,
    InitResponse,
    OverviewResponse,
    SeedRequest,
    SeedResponse,
    WeekStripResponse,
)
from app.services.botanical_service import compute_botanical_status
from app.services.overview_service import build_daily_overview, build_week_strip
from app.services.seed_service import get_table_counts, seed_default_data

router = APIRouter(tags=["System & Health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Sistem ve veritabanı sağlık durumu",
)
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    """Verify API availability, SQLite connectivity, and current table metrics."""
    database_ok = True
    tables: list[str] = []
    record_counts: dict[str, int] = {}

    try:
        db.execute(text("SELECT 1"))
        tables = init_db()
        record_counts = get_table_counts(db)
    except Exception:
        database_ok = False

    return HealthResponse(
        status="ok" if database_ok else "degraded",
        app_name=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        database_ok=database_ok,
        database_engine=engine.dialect.name,
        tables=tables,
        record_counts=record_counts,
        is_seeded=record_counts.get("phases", 0) > 0,
        server_time=datetime.now(timezone.utc),
    )


@router.post(
    "/system/init",
    response_model=InitResponse,
    summary="Veritabanı tablolarını başlat (idempotent)",
)
def initialize_database() -> InitResponse:
    """Ensure all ORM tables exist in the database."""
    tables = init_db()
    return InitResponse(
        status="ok",
        tables=tables,
        message=f"{len(tables)} veritabanı tablosu doğrulandı ve hazırlandı.",
    )


@router.post(
    "/system/seed",
    response_model=SeedResponse,
    summary="Varsayılan başlangıç verilerini yükle",
)
def seed_database(
    payload: SeedRequest = Body(default_factory=SeedRequest),
    db: Session = Depends(get_db),
) -> SeedResponse:
    """Populate starter Personal OS data (phases, resit courses, habits, tasks, wellness)."""
    did_seed, created_counts = seed_default_data(db, force=payload.force)
    if not did_seed:
        return SeedResponse(
            status="already_seeded",
            created_counts={},
            message="Veritabanı zaten başlangıç verilerini içeriyor. Yenilemek için force=true gönderin.",
        )
    return SeedResponse(
        status="seeded",
        created_counts=created_counts,
        message="Örnek fazlar, büt dersleri, alışkanlıklar ve günlük kayıtlar yüklendi.",
    )


@router.get(
    "/system/overview",
    response_model=OverviewResponse,
    summary="Seçili gün için çekirdek kontrol paneli özeti",
)
def get_system_overview(
    target_date: Optional[date] = Query(
        default=None,
        description="ISO tarih (YYYY-MM-DD). Boş bırakılırsa bugünün özeti döner.",
    ),
    db: Session = Depends(get_db),
) -> OverviewResponse:
    """Return active phase, daily KPIs, tasks, habits, and upcoming exams for the dashboard."""
    resolved_date = target_date or date.today()
    return build_daily_overview(db, resolved_date)


@router.get(
    "/system/week-strip",
    response_model=WeekStripResponse,
    summary="Seçili tarihin haftası (Pazartesi–Pazar) için 7 günlük özet şeridi",
)
def get_system_week_strip(
    target_date: Optional[date] = Query(
        default=None,
        description="ISO tarih (YYYY-MM-DD). Boş bırakılırsa bugünün bulunduğu hafta döner.",
    ),
    db: Session = Depends(get_db),
) -> WeekStripResponse:
    """Return Monday-Sunday 7-day completion, workout, and mood metrics without N+1 queries."""
    resolved_date = target_date or date.today()
    return build_week_strip(db, resolved_date)


@router.get(
    "/system/botanical",
    response_model=BotanicalStatusResponse,
    summary="Haftalık alışkanlık, su, spor ve görev ilerlemesine göre botanik büyüme durumu (v3.0)",
)
def get_system_botanical(
    target_date: Optional[date] = Query(
        default=None,
        description="ISO tarih (YYYY-MM-DD). Boş bırakılırsa bugünün bulunduğu hafta hesaplanır.",
    ),
    db: Session = Depends(get_db),
) -> BotanicalStatusResponse:
    """Compute weekly 0-100 botanical growth score and 5-stage bloom status."""
    resolved_date = target_date or date.today()
    return compute_botanical_status(db, resolved_date)
