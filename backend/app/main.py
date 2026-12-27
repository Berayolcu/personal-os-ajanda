"""FastAPI application entry point for Personal OS."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    academic_router,
    focus_router,
    habits_router,
    health_router,
    phases_router,
    quick_add_router,
    tasks_router,
)
from app.core.config import settings
from app.core.database import init_db


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite schema automatically on application startup."""
    init_db()
    yield


def create_app() -> FastAPI:
    """Application factory enabling clean testing and modular growth."""
    application = FastAPI(
        title=f"{settings.app_name} API",
        version=settings.app_version,
        description=(
            "Resetlenme, Akademik (Büt), Spor, Beslenme ve Mental Takip Ajandası "
            "(Personal OS) için modüler FastAPI servisi (Modül 1–9 aktif)."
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

    # Tüm modüler v1 router kayıtları
    prefix = settings.api_v1_prefix
    application.include_router(health_router, prefix=prefix)
    application.include_router(phases_router, prefix=prefix)
    application.include_router(tasks_router, prefix=prefix)
    application.include_router(academic_router, prefix=prefix)
    application.include_router(focus_router, prefix=prefix)
    application.include_router(habits_router, prefix=prefix)
    application.include_router(quick_add_router, prefix=prefix)

    @application.get("/", tags=["Root"], summary="API giriş bilgisi")
    def root() -> dict[str, str]:
        return {
            "app": settings.app_name,
            "version": settings.app_version,
            "docs": "/docs",
            "health": f"{settings.api_v1_prefix}/health",
        }

    return application


app = create_app()
