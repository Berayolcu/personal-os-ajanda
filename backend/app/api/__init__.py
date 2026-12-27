"""Modular v1 API router exports."""

from app.api.academic import router as academic_router
from app.api.focus import router as focus_router
from app.api.habits import router as habits_router
from app.api.health import router as health_router
from app.api.phases import router as phases_router
from app.api.quick_add import router as quick_add_router
from app.api.tasks import router as tasks_router

__all__ = [
    "academic_router",
    "focus_router",
    "habits_router",
    "health_router",
    "phases_router",
    "quick_add_router",
    "tasks_router",
]
