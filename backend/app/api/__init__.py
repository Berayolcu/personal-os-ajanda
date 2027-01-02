"""Modular v1 API router exports (Modül 1–20)."""

from app.api.academic import router as academic_router
from app.api.analytics import router as analytics_router
from app.api.finance import router as finance_router
from app.api.focus import focus_sessions_router, router as focus_router
from app.api.habits import router as habits_router
from app.api.health import router as health_router
from app.api.insights import router as insights_router
from app.api.journal import router as journal_router
from app.api.library import router as library_router
from app.api.media import router as media_router
from app.api.phases import router as phases_router
from app.api.quick_add import router as quick_add_router
from app.api.search import router as search_router
from app.api.settings import router as settings_router
from app.api.tasks import router as tasks_router
from app.api.vision import router as vision_router
from app.api.wellness import router as wellness_router

__all__ = [
    "academic_router",
    "analytics_router",
    "finance_router",
    "focus_router",
    "focus_sessions_router",
    "habits_router",
    "health_router",
    "insights_router",
    "journal_router",
    "library_router",
    "media_router",
    "phases_router",
    "quick_add_router",
    "search_router",
    "settings_router",
    "tasks_router",
    "vision_router",
    "wellness_router",
]
