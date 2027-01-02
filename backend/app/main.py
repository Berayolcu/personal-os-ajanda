"""FastAPI application entry point for Personal OS (20/20 Modül + Statik Offline SPA Servisi)."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from app.api import (
    academic_router,
    analytics_router,
    finance_router,
    focus_router,
    focus_sessions_router,
    habits_router,
    health_router,
    insights_router,
    journal_router,
    library_router,
    media_router,
    phases_router,
    quick_add_router,
    search_router,
    settings_router,
    tasks_router,
    vision_router,
    wellness_router,
)
from app.core.config import PROJECT_ROOT, settings
from app.core.database import init_db
from app.services.backup_service import run_daily_backup

FRONTEND_DIST_DIR: Path = (PROJECT_ROOT / "frontend" / "dist").resolve()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite schema (without auto-seeding) and run idempotent daily backup on startup."""
    init_db()
    try:
        run_daily_backup(force=False)
    except Exception:
        # Yedekleme hatası uygulamanın açılmasını engellemesin
        pass
    yield


def _resolve_static_file(dist_dir: Path, relative_path: str) -> Path | None:
    """Safely resolve a file path inside frontend/dist without directory traversal."""
    cleaned = relative_path.lstrip("/")
    if not cleaned:
        return None
    candidate = (dist_dir / cleaned).resolve()
    try:
        if candidate.is_relative_to(dist_dir) and candidate.is_file():
            return candidate
    except ValueError:
        return None
    return None


def create_app() -> FastAPI:
    """Application factory serving both REST API (/api/v1/*) and built Vite SPA (frontend/dist)."""
    application = FastAPI(
        title=f"{settings.app_name} API",
        version=settings.app_version,
        description=(
            "ResetOS v3.0 Boutique Life OS — Kişisel Yaşam, Akademik (Büt), Spor, "
            "Kütüphane, Vizyon, Bütçe ve Analitik Ajandası için yerel FastAPI servisi."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # 1. Tüm modüler v1 API router kayıtları (/api/v1/*)
    prefix = settings.api_v1_prefix
    application.include_router(health_router, prefix=prefix)
    application.include_router(phases_router, prefix=prefix)
    application.include_router(tasks_router, prefix=prefix)
    application.include_router(academic_router, prefix=prefix)
    application.include_router(focus_router, prefix=prefix)
    application.include_router(focus_sessions_router, prefix=prefix)
    application.include_router(habits_router, prefix=prefix)
    application.include_router(wellness_router, prefix=prefix)
    application.include_router(journal_router, prefix=prefix)
    application.include_router(library_router, prefix=prefix)
    application.include_router(vision_router, prefix=prefix)
    application.include_router(finance_router, prefix=prefix)
    application.include_router(media_router, prefix=prefix)
    application.include_router(analytics_router, prefix=prefix)
    application.include_router(insights_router, prefix=prefix)
    application.include_router(settings_router, prefix=prefix)
    application.include_router(search_router, prefix=prefix)
    application.include_router(quick_add_router, prefix=prefix)

    # 2. Vite üretim çıktısı (/assets/*) doğrudan servis edilir
    assets_dir = FRONTEND_DIST_DIR / "assets"
    if assets_dir.is_dir():
        application.mount(
            "/assets",
            StaticFiles(directory=str(assets_dir)),
            name="frontend-assets",
        )

    @application.get("/", include_in_schema=False)
    def serve_root() -> Response:
        index_file = FRONTEND_DIST_DIR / "index.html"
        if index_file.is_file():
            return FileResponse(index_file, media_type="text/html; charset=utf-8")
        return JSONResponse(
            {
                "app": settings.app_name,
                "version": settings.app_version,
                "docs": "/docs",
                "health": f"{settings.api_v1_prefix}/health",
                "note": "Frontend üretim çıktısı bulunamadı. frontend/ içinde 'npm run build' çalıştırın.",
            }
        )

    # 3. SPA Catch-All (API dışı tüm GET yolları statik dosyayı veya index.html'i döndürür)
    @application.get("/{full_path:path}", include_in_schema=False)
    def serve_spa_catch_all(full_path: str) -> Response:
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="API uç noktası bulunamadı.")

        static_match = _resolve_static_file(FRONTEND_DIST_DIR, full_path)
        if static_match is not None:
            return FileResponse(static_match)

        index_file = FRONTEND_DIST_DIR / "index.html"
        if index_file.is_file():
            return FileResponse(index_file, media_type="text/html; charset=utf-8")

        raise HTTPException(
            status_code=404,
            detail="Frontend dist/index.html bulunamadı. Önce 'npm run build' çalıştırın.",
        )

    return application


app = create_app()
