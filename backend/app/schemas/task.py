"""Pydantic v2 schemas for Time-Blocked Tasks (Modül 6) and Habits (Modül 9)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.phase import ORMModel

TaskCategory = Literal[
    "reset",
    "academic",
    "fitness",
    "nutrition",
    "mental",
    "social",
    "personal",
]
TaskPriority = Literal["low", "medium", "high", "urgent"]
TaskStatus = Literal["todo", "in_progress", "done", "archived"]
TimeBlock = Literal["morning", "midday", "afternoon", "evening", "anytime"]
EnergyLevel = Literal["low", "medium", "high"]
HabitFrequency = Literal["daily", "weekdays", "weekly"]


class TaskBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = None
    category: TaskCategory = "personal"
    priority: TaskPriority = "medium"
    status: TaskStatus = "todo"
    time_block: TimeBlock = "anytime"
    sort_order: int = 0
    due_date: Optional[date] = None
    scheduled_time: Optional[str] = Field(default=None, max_length=8)
    estimated_minutes: Optional[int] = Field(default=None, ge=1, le=600)
    energy_level: EnergyLevel = "medium"
    is_frog: bool = False
    phase_id: Optional[int] = None
    course_id: Optional[int] = None


class TaskCreate(TaskBase):
    pass


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = None
    category: Optional[TaskCategory] = None
    priority: Optional[TaskPriority] = None
    status: Optional[TaskStatus] = None
    time_block: Optional[TimeBlock] = None
    sort_order: Optional[int] = None
    due_date: Optional[date] = None
    scheduled_time: Optional[str] = Field(default=None, max_length=8)
    estimated_minutes: Optional[int] = Field(default=None, ge=1, le=600)
    energy_level: Optional[EnergyLevel] = None
    is_frog: Optional[bool] = None
    phase_id: Optional[int] = None
    course_id: Optional[int] = None


class TaskMoveRequest(BaseModel):
    time_block: TimeBlock
    due_date: Optional[date] = None
    sort_order: Optional[int] = None


class TaskRead(ORMModel, TaskBase):
    id: int
    completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class TaskBlocksResponse(BaseModel):
    target_date: date
    total: int
    completed: int
    blocks: dict[TimeBlock, list[TaskRead]]
    tasks: list[TaskRead]


class TimeBlockSummaryItem(BaseModel):
    block: TimeBlock
    label: str
    total: int
    completed: int
    next_task_title: Optional[str] = None


class HabitBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=140)
    icon: str = Field(default="sparkles", max_length=32)
    category: str = Field(default="reset", max_length=32)
    frequency: HabitFrequency = "daily"
    target_count: int = Field(default=1, ge=1, le=20)
    unit: Optional[str] = Field(default=None, max_length=32)
    color_token: str = Field(default="sage", max_length=32)
    is_active: bool = True
    sort_order: int = 0
    phase_id: Optional[int] = None


class HabitCreate(HabitBase):
    pass


class HabitUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=140)
    icon: Optional[str] = Field(default=None, max_length=32)
    category: Optional[str] = Field(default=None, max_length=32)
    frequency: Optional[HabitFrequency] = None
    target_count: Optional[int] = Field(default=None, ge=1, le=20)
    unit: Optional[str] = Field(default=None, max_length=32)
    color_token: Optional[str] = Field(default=None, max_length=32)
    is_active: Optional[bool] = None
    sort_order: Optional[int] = None
    phase_id: Optional[int] = None


class HabitRead(ORMModel, HabitBase):
    id: int
    created_at: datetime
    updated_at: datetime


class HabitWithStatus(ORMModel):
    id: int
    title: str
    icon: str = "sparkles"
    category: str
    frequency: str
    target_count: int
    unit: Optional[str] = None
    color_token: str
    is_completed_today: bool = False
    completed_count_today: int = 0
    current_streak: int = 0


class HabitDayCell(BaseModel):
    date: date
    is_completed: bool
    completed_count: int


class HabitWeeklyItem(BaseModel):
    id: int
    title: str
    icon: str
    category: str
    frequency: str
    target_count: int
    unit: Optional[str] = None
    color_token: str
    is_active: bool
    current_streak: int
    longest_streak: int
    weekly_completed: int
    completion_rate: int
    days: list[HabitDayCell]


class HabitWeeklyDayHeader(BaseModel):
    date: date
    day_short: str
    day_number: int
    is_today: bool


class HabitWeeklyMatrixResponse(BaseModel):
    start_date: date
    end_date: date
    days: list[HabitWeeklyDayHeader]
    habits: list[HabitWeeklyItem]
    total_completed_week: int
    total_possible_week: int


class HabitToggleRequest(BaseModel):
    """Belirli bir tarih için alışkanlık durumunu aç/kapa gövdesi (v3.0)."""

    log_date: Optional[date] = None


class MonthlyHabitItem(BaseModel):
    """Aylık 31 günlük nokta matrisinde tek bir alışkanlık satırı (v3.0)."""

    id: int
    name: str
    icon: str = "sparkles"
    category: str
    frequency: str = "daily"
    target_per_week: int
    color: str
    streak: int
    completed_days: list[int] = Field(default_factory=list)
    completed_today: bool = False
    month_completion_count: int = 0
    month_completion_pct: int = 0


class MonthlyHabitMatrixResponse(BaseModel):
    """Seçili ayın (28–31 gün) alışkanlık nokta matrisi yanıtı (v3.0)."""

    year: int
    month: int
    month_label: str
    days_in_month: int
    today_day: Optional[int] = None
    today_done_count: int = 0
    active_habit_count: int = 0
    habits: list[MonthlyHabitItem] = Field(default_factory=list)
