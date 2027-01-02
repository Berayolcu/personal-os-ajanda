"""Shared system, health, seed, quick-add, and dashboard overview schemas."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.academic import StudyTechnique, UpcomingExamSummary
from app.schemas.journal import JournalEntryRead, MoodEntryRead, SocialEventRead
from app.schemas.phase import PhaseRead
from app.schemas.system_phase5 import InsightsResponse, UserPreferencesRead
from app.schemas.task import (
    HabitWithStatus,
    TaskCategory,
    TaskPriority,
    TaskRead,
    TimeBlock,
    TimeBlockSummaryItem,
)
from app.schemas.wellness import WorkoutType


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    app_name: str
    version: str
    environment: str
    database_ok: bool
    database_engine: str
    tables: list[str]
    record_counts: dict[str, int]
    is_seeded: bool
    server_time: datetime


class InitResponse(BaseModel):
    status: Literal["ok"]
    tables: list[str]
    message: str


class SeedRequest(BaseModel):
    force: bool = Field(
        default=False,
        description="True ise mevcut örnek veriler temizlenip varsayılan kayıtlar yeniden oluşturulur.",
    )


class SeedResponse(BaseModel):
    status: Literal["seeded", "already_seeded"]
    created_counts: dict[str, int]
    message: str


class DailyMetrics(BaseModel):
    tasks_completed: int
    tasks_total: int
    habits_completed: int
    habits_total: int
    top_habit_streak: int = 0
    study_minutes: int
    weekly_study_minutes: int = 0
    target_study_minutes: int
    water_ml: int
    target_water_ml: int
    water_percent: int = 0
    sleep_hours: Optional[float] = None
    sleep_quality: Optional[int] = None
    biometric_energy_level: Optional[int] = None
    target_sleep_hours: float
    workout_minutes: int
    today_workout_title: Optional[str] = None
    today_workout_completed: bool = False
    today_workout_planned: int = 0
    calories_logged: int
    target_calories: int
    latest_mood_score: Optional[int] = None
    latest_mood_tag: Optional[str] = None
    latest_energy_score: Optional[int] = None
    latest_stress_score: Optional[int] = None


class OverviewResponse(BaseModel):
    target_date: date
    active_phase: Optional[PhaseRead] = None
    active_phase_days_remaining: Optional[int] = None
    active_phase_progress_percent: int = 0
    phases: list[PhaseRead] = Field(default_factory=list)
    metrics: DailyMetrics
    time_blocks: list[TimeBlockSummaryItem] = Field(default_factory=list)
    tasks: list[TaskRead] = Field(default_factory=list)
    habits: list[HabitWithStatus] = Field(default_factory=list)
    upcoming_exams: list[UpcomingExamSummary] = Field(default_factory=list)
    next_exam: Optional[UpcomingExamSummary] = None
    latest_mood: Optional[MoodEntryRead] = None
    latest_journal: Optional[JournalEntryRead] = None
    next_social_event: Optional[SocialEventRead] = None
    insights: Optional[InsightsResponse] = None
    preferences: Optional[UserPreferencesRead] = None
    is_seeded: bool = False


class QuickAddRequest(BaseModel):
    """Unified payload for the Ctrl+K / Cmd+K Quick Add modal."""

    kind: Literal["task", "study", "wellness", "journal"]
    target_date: Optional[date] = None
    title: str = Field(..., min_length=1, max_length=200)
    notes: Optional[str] = None

    # Task fields
    category: TaskCategory = "personal"
    priority: TaskPriority = "medium"
    time_block: TimeBlock = "anytime"
    is_frog: bool = False

    # Study fields
    duration_minutes: int = Field(default=45, ge=5, le=480)
    technique: StudyTechnique = "deep_work"
    focus_rating: Optional[int] = Field(default=4, ge=1, le=5)

    # Wellness fields
    wellness_mode: Literal["water", "workout"] = "water"
    water_delta_ml: int = Field(default=250, ge=50, le=3000)
    workout_type: WorkoutType = "walk"

    # Journal / Mental fields
    mood_score: int = Field(default=4, ge=1, le=5)
    energy_score: int = Field(default=3, ge=1, le=5)
    stress_score: int = Field(default=2, ge=1, le=5)


class QuickAddResponse(BaseModel):
    kind: str
    id: int
    summary: str
    created_at: datetime


class WaterAddRequest(BaseModel):
    target_date: Optional[date] = None
    delta_ml: int = Field(default=250, ge=-2000, le=3000)


class WaterAddResponse(BaseModel):
    log_date: date
    water_ml: int


class WeekStripDayResponse(BaseModel):
    """Tek bir gün için haftalık şerit özet verisi (v3.0)."""

    date: date
    day_short: str
    day_num: int
    is_today: bool
    is_selected: bool
    tasks_total: int = 0
    tasks_completed: int = 0
    habits_total: int = 0
    habits_completed: int = 0
    has_workout_planned: bool = False
    workout_completed: bool = False
    mood_score: Optional[int] = None
    completion_pct: int = 0


class WeekStripResponse(BaseModel):
    """Pazartesi–Pazar 7 günlük haftalık şerit yanıtı (v3.0)."""

    week_label: str
    week_start: date
    week_end: date
    week_completion_pct: int = 0
    days: list[WeekStripDayResponse] = Field(default_factory=list)


class BotanicalBreakdown(BaseModel):
    """Haftalık botanik büyüme puanının alt kırılımı (v3.0)."""

    habits_done: int = 0
    water_days_met: int = 0
    workouts_done: int = 0
    tasks_done: int = 0


class BotanicalStatusResponse(BaseModel):
    """Haftalık büyüyen dijital botanik saksı durumu (v3.0)."""

    week_label: str
    growth_score: int = 0
    stage: int = 0
    stage_key: Literal["seed", "sprout", "leafy", "bud", "bloom"] = "seed"
    stage_label: str = "Tohum"
    next_stage_at: Optional[int] = 15
    gentle_message: str
    breakdown: BotanicalBreakdown
