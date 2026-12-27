"""ORM models for academic tracking, resit exams (Büt), exam topics, and deep study sessions."""

from __future__ import annotations

from datetime import date, datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.phase import Phase
    from app.models.task import Task


class Course(TimestampMixin, Base):
    """University course, with dedicated support for resit (Bütünleme) preparation."""

    __tablename__ = "courses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    phase_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("phases.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    code: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    term: Mapped[str] = mapped_column(String(64), default="Bütünleme Dönemi", nullable=False)
    is_resit: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)
    credits: Mapped[float] = mapped_column(Float, default=3.0, nullable=False)
    target_grade: Mapped[str] = mapped_column(String(16), default="BB", nullable=False)
    current_progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)  # 0..100
    instructor: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    color_token: Mapped[str] = mapped_column(String(32), default="indigo", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    phase: Mapped[Optional["Phase"]] = relationship("Phase", back_populates="courses")
    exams: Mapped[list["Exam"]] = relationship(
        "Exam",
        back_populates="course",
        cascade="all, delete-orphan",
        order_by="Exam.exam_date",
    )
    topics: Mapped[list["ExamTopic"]] = relationship(
        "ExamTopic",
        back_populates="course",
        cascade="all, delete-orphan",
        order_by="ExamTopic.sort_order, ExamTopic.id",
    )
    study_sessions: Mapped[list["StudySession"]] = relationship(
        "StudySession",
        back_populates="course",
    )
    tasks: Mapped[list["Task"]] = relationship("Task", back_populates="course")


class Exam(TimestampMixin, Base):
    """Scheduled resit, midterm, final, or project deadline tied to a course."""

    __tablename__ = "exams"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    course_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("courses.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    exam_type: Mapped[str] = mapped_column(
        String(24),
        default="resit",
        nullable=False,
    )  # resit | midterm | final | quiz | project
    exam_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
    location: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    weight_percent: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    status: Mapped[str] = mapped_column(
        String(24),
        default="upcoming",
        nullable=False,
    )  # upcoming | completed | missed
    topics_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    course: Mapped["Course"] = relationship("Course", back_populates="exams")
    topics: Mapped[list["ExamTopic"]] = relationship("ExamTopic", back_populates="exam")


class ExamTopic(TimestampMixin, Base):
    """Individual syllabus topic inside a course/exam with past-paper tracking."""

    __tablename__ = "exam_topics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    course_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("courses.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    exam_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("exams.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20),
        default="todo",
        index=True,
        nullable=False,
    )  # todo | in_progress | review | done
    solved_past_paper: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    course: Mapped["Course"] = relationship("Course", back_populates="topics")
    exam: Mapped[Optional["Exam"]] = relationship("Exam", back_populates="topics")


class StudySession(TimestampMixin, Base):
    """Logged focused study block (Pomodoro, deep work, past-paper review)."""

    __tablename__ = "study_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    course_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("courses.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    task_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("tasks.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    session_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    technique: Mapped[str] = mapped_column(
        String(24),
        default="deep_work",
        nullable=False,
    )  # pomodoro | deep_work | review | mock_exam
    focus_rating: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # 1..5
    topic: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    course: Mapped[Optional["Course"]] = relationship("Course", back_populates="study_sessions")
    task: Mapped[Optional["Task"]] = relationship("Task", back_populates="study_sessions")
