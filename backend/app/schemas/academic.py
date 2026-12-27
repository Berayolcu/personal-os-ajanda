"""Pydantic v2 schemas for Academic Courses, Exams, ExamTopics (Modül 7), and Focus Sessions (Modül 8)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.phase import ORMModel

ExamType = Literal["resit", "midterm", "final", "quiz", "project"]
ExamStatus = Literal["upcoming", "completed", "missed"]
TopicStatus = Literal["todo", "in_progress", "review", "done"]
StudyTechnique = Literal["pomodoro", "deep_work", "review", "mock_exam"]


class ExamTopicBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    status: TopicStatus = "todo"
    solved_past_paper: bool = False
    notes: Optional[str] = None
    exam_id: Optional[int] = None
    sort_order: int = 0


class ExamTopicCreate(ExamTopicBase):
    pass


class ExamTopicUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    status: Optional[TopicStatus] = None
    solved_past_paper: Optional[bool] = None
    notes: Optional[str] = None
    exam_id: Optional[int] = None
    sort_order: Optional[int] = None


class ExamTopicRead(ORMModel, ExamTopicBase):
    id: int
    course_id: int
    created_at: datetime
    updated_at: datetime


class CourseBase(BaseModel):
    code: str = Field(..., min_length=2, max_length=32)
    name: str = Field(..., min_length=2, max_length=160)
    term: str = Field(default="Bütünleme Dönemi", max_length=64)
    is_resit: bool = True
    credits: float = Field(default=3.0, ge=0.0, le=30.0)
    target_grade: str = Field(default="BB", max_length=16)
    current_progress: int = Field(default=0, ge=0, le=100)
    instructor: Optional[str] = Field(default=None, max_length=120)
    color_token: str = Field(default="indigo", max_length=32)
    status: Literal["active", "passed", "archived"] = "active"
    notes: Optional[str] = None
    phase_id: Optional[int] = None


class CourseCreate(CourseBase):
    pass


class CourseUpdate(BaseModel):
    code: Optional[str] = Field(default=None, min_length=2, max_length=32)
    name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    term: Optional[str] = Field(default=None, max_length=64)
    is_resit: Optional[bool] = None
    credits: Optional[float] = Field(default=None, ge=0.0, le=30.0)
    target_grade: Optional[str] = Field(default=None, max_length=16)
    current_progress: Optional[int] = Field(default=None, ge=0, le=100)
    instructor: Optional[str] = Field(default=None, max_length=120)
    color_token: Optional[str] = Field(default=None, max_length=32)
    status: Optional[Literal["active", "passed", "archived"]] = None
    notes: Optional[str] = None
    phase_id: Optional[int] = None


class CourseRead(ORMModel, CourseBase):
    id: int
    topics: list[ExamTopicRead] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class ExamBase(BaseModel):
    course_id: int
    title: str = Field(..., min_length=1, max_length=160)
    exam_type: ExamType = "resit"
    exam_date: datetime
    location: Optional[str] = Field(default=None, max_length=120)
    weight_percent: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    score: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    status: ExamStatus = "upcoming"
    topics_json: Optional[str] = None


class ExamCreate(ExamBase):
    pass


class ExamUpdate(BaseModel):
    course_id: Optional[int] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    exam_type: Optional[ExamType] = None
    exam_date: Optional[datetime] = None
    location: Optional[str] = Field(default=None, max_length=120)
    weight_percent: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    score: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    status: Optional[ExamStatus] = None
    topics_json: Optional[str] = None


class ExamRead(ORMModel, ExamBase):
    id: int
    course_code: str = ""
    course_name: str = ""
    course_color_token: str = "indigo"
    course_progress: int = 0
    days_remaining: int = 0
    created_at: datetime
    updated_at: datetime


class UpcomingExamSummary(BaseModel):
    id: int
    course_code: str
    course_name: str
    title: str
    exam_type: str
    exam_date: datetime
    days_remaining: int
    course_progress: int


class StudySessionCreate(BaseModel):
    course_id: Optional[int] = None
    task_id: Optional[int] = None
    duration_minutes: int = Field(..., ge=1, le=720)
    completed_at: Optional[datetime] = None
    session_date: Optional[date] = None
    technique: StudyTechnique = "pomodoro"
    focus_rating: Optional[int] = Field(default=4, ge=1, le=5)
    topic: Optional[str] = Field(default=None, max_length=200)
    notes: Optional[str] = None


class StudySessionRead(ORMModel):
    id: int
    course_id: Optional[int] = None
    task_id: Optional[int] = None
    course_code: Optional[str] = None
    course_name: Optional[str] = None
    task_title: Optional[str] = None
    session_date: date
    started_at: datetime
    ended_at: Optional[datetime] = None
    duration_minutes: int
    technique: StudyTechnique
    focus_rating: Optional[int] = None
    topic: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class CourseFocusBreakdown(BaseModel):
    course_id: Optional[int] = None
    course_code: str
    course_name: str
    color_token: str
    total_minutes: int
    sessions_count: int


class DailyFocusPoint(BaseModel):
    date: date
    day_short: str
    minutes: int


class StudySessionSummaryResponse(BaseModel):
    target_date: date
    daily_minutes: int
    daily_sessions_count: int
    target_daily_minutes: int
    weekly_minutes: int
    weekly_sessions_count: int
    by_course: list[CourseFocusBreakdown]
    weekly_trend: list[DailyFocusPoint]
    today_sessions: list[StudySessionRead]
