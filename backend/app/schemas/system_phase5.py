"""Pydantic v2 schemas for Analytics (M18), Smart Insights (M19), and Preferences/Export/Import (M20)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

PomodoroPreset = Literal["50/10", "25/5", "15/3"]
WeekdayKey = Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
ThemePalette = Literal[
    "velvet_plum",
    "powder_lilac",
    "berry_cream",
    "midnight_lavender",
]
InsightSeverity = Literal["info", "gentle", "attention"]
InsightActionType = Literal[
    "flex_mode",
    "brain_dump",
    "workout",
    "hydration",
    "academic",
    "celebrate",
]


# ---------------------------------------------------------------------------
# Modül 18: Analytics Summary
# ---------------------------------------------------------------------------
class AnalyticsStudyDay(BaseModel):
    date: date
    day_short: str
    day_number: int
    minutes: int


class AnalyticsCourseShare(BaseModel):
    course_id: Optional[int] = None
    course_code: str
    course_name: str
    color_token: str
    total_minutes: int
    percent: int


class AnalyticsCorrelationPoint(BaseModel):
    date: date
    day_short: str
    day_number: int
    sleep_hours: Optional[float] = None
    energy_level: Optional[int] = None
    mood_score: Optional[int] = None
    stress_level: Optional[int] = None


class AnalyticsWorkoutTypeItem(BaseModel):
    workout_type: str
    label: str
    count: int
    total_minutes: int


class AnalyticsWorkoutMetrics(BaseModel):
    completed_count: int
    planned_count: int
    completion_rate: int
    total_minutes: int
    avg_rpe: Optional[float] = None
    by_type: list[AnalyticsWorkoutTypeItem] = Field(default_factory=list)


class AnalyticsConsistencyMetrics(BaseModel):
    habit_completion_rate: int
    habits_completed_total: int
    habits_possible_total: int
    hydration_target_rate: int
    hydration_ok_days: int
    avg_water_ml: int
    target_water_ml: int


class AnalyticsSummaryResponse(BaseModel):
    days_count: int
    start_date: date
    end_date: date
    total_study_minutes: int
    avg_daily_study_minutes: int
    study_series: list[AnalyticsStudyDay]
    by_course: list[AnalyticsCourseShare]
    workouts: AnalyticsWorkoutMetrics
    correlation_series: list[AnalyticsCorrelationPoint]
    avg_sleep_hours: Optional[float] = None
    avg_energy_level: Optional[float] = None
    avg_mood_score: Optional[float] = None
    avg_stress_level: Optional[float] = None
    consistency: AnalyticsConsistencyMetrics


class YearPixelDay(BaseModel):
    date: date
    month: int
    day: int
    mood_score: Optional[int] = None
    mood_tag: Optional[str] = None
    habits_done: int = 0
    workout_done: bool = False
    focus_minutes: int = 0
    tasks_done: int = 0
    composite_level: int = 0


class YearInPixelsResponse(BaseModel):
    year: int
    days_in_year: int
    active_days_count: int
    longest_active_streak: int
    avg_mood_score: Optional[float] = None
    total_workouts: int
    total_focus_minutes: int
    days: list[YearPixelDay]


class MonthlyPostcardResponse(BaseModel):
    year: int
    month: int
    month_label: str
    total_focus_minutes: int
    tasks_completed: int
    habits_completed: int
    workouts_completed: int
    avg_sleep_hours: Optional[float] = None
    avg_mood_score: Optional[float] = None
    dominant_mood_tag: Optional[str] = None
    books_finished: int
    pages_read: int
    vision_achieved: int
    total_saved_amount: float
    highlight_quote: Optional[str] = None
    editorial_note: str


# ---------------------------------------------------------------------------
# Modül 19: Smart Notifications & Flex Mode
# ---------------------------------------------------------------------------
class InsightRecommendation(BaseModel):
    id: str
    severity: InsightSeverity
    action_type: InsightActionType
    title: str
    message: str
    action_label: str
    target_route: str


class InsightsResponse(BaseModel):
    target_date: date
    suggest_flex_mode: bool
    flex_reason: Optional[str] = None
    summary_tone: Literal["calm", "gentle_flex", "energized"]
    recommendations: list[InsightRecommendation]


# ---------------------------------------------------------------------------
# Modül 20: Preferences, Backup Export & Restore Import
# ---------------------------------------------------------------------------
class UserPreferencesRead(BaseModel):
    daily_water_target_ml: int = Field(default=2500, ge=1000, le=6000)
    default_pomodoro_preset: PomodoroPreset = "50/10"
    workout_days: list[WeekdayKey] = Field(default_factory=lambda: ["wed", "fri", "sun"])
    flex_energy_threshold: int = Field(default=2, ge=1, le=4)
    flex_sleep_threshold: float = Field(default=6.0, ge=4.0, le=8.5)
    flex_stress_threshold: int = Field(default=4, ge=2, le=5)
    flex_mode_enabled: bool = False
    theme_palette: ThemePalette = "velvet_plum"
    sound_effects_enabled: bool = False


class UserPreferencesUpdate(BaseModel):
    daily_water_target_ml: Optional[int] = Field(default=None, ge=1000, le=6000)
    default_pomodoro_preset: Optional[PomodoroPreset] = None
    workout_days: Optional[list[WeekdayKey]] = None
    flex_energy_threshold: Optional[int] = Field(default=None, ge=1, le=4)
    flex_sleep_threshold: Optional[float] = Field(default=None, ge=4.0, le=8.5)
    flex_stress_threshold: Optional[int] = Field(default=None, ge=2, le=5)
    flex_mode_enabled: Optional[bool] = None
    theme_palette: Optional[ThemePalette] = None
    sound_effects_enabled: Optional[bool] = None


class BackupPayload(BaseModel):
    app_name: str = "Personal OS"
    app_version: str = "3.0.0"
    schema_version: int = 1
    exported_at: datetime
    table_counts: dict[str, int]
    data: dict[str, list[dict[str, Any]]]


class ImportBackupRequest(BaseModel):
    schema_version: Optional[int] = 1
    data: dict[str, list[dict[str, Any]]]


class ImportBackupResponse(BaseModel):
    status: Literal["restored"]
    restored_counts: dict[str, int]
    total_records: int
    message: str


# ---------------------------------------------------------------------------
# Faz 6: Automated Daily SQLite Backups (30-Day Retention)
# ---------------------------------------------------------------------------
class BackupFileItem(BaseModel):
    filename: str
    backup_date: str
    size_bytes: int
    size_human: str
    created_at: datetime
    is_manual: bool = False
    label: Optional[str] = None


class BackupListResponse(BaseModel):
    backup_dir: str
    retention_days: int
    total_count: int
    total_size_bytes: int
    media_file_count: int = 0
    media_total_bytes: int = 0
    backups: list[BackupFileItem]


class BackupRunResponse(BaseModel):
    status: Literal["created", "already_exists", "skipped"]
    backup: Optional[BackupFileItem] = None
    pruned_count: int = 0
    message: str


class WipeAllRequest(BaseModel):
    confirm: bool = Field(
        default=False,
        description="Tüm verilerin silinmesini onaylamak için true olmalıdır.",
    )
    confirmation_text: str = Field(
        default="",
        description='Güvenlik doğrulaması için tam olarak "SIFIRLA" gönderilmelidir.',
    )


class WipeAllResponse(BaseModel):
    status: Literal["wiped"]
    deleted_counts: dict[str, int]
    remaining_counts: dict[str, int]
    total_deleted: int
    backup: Optional[BackupRunResponse] = None
    preferences: UserPreferencesRead
    message: str
