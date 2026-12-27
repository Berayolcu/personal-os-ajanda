"""Business logic service for Academic Courses, Resit Exams, Topics (Modül 7), and Focus Sessions (Modül 8)."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Course, Exam, ExamTopic, Phase, StudySession, Task
from app.schemas import (
    CourseCreate,
    CourseFocusBreakdown,
    CourseRead,
    CourseUpdate,
    DailyFocusPoint,
    ExamCreate,
    ExamRead,
    ExamTopicCreate,
    ExamTopicRead,
    ExamTopicUpdate,
    ExamUpdate,
    StudySessionCreate,
    StudySessionRead,
    StudySessionSummaryResponse,
)

_TR_WEEKDAYS_SHORT = ("Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz")


def _recalculate_course_progress(db: Session, course: Course) -> None:
    """Recompute course completion percentage automatically from its topics."""
    topics = list(
        db.execute(select(ExamTopic).where(ExamTopic.course_id == course.id)).scalars()
    )
    if not topics:
        return
    score_sum = 0.0
    for topic in topics:
        if topic.status == "done":
            score_sum += 1.0
        elif topic.status == "review":
            score_sum += 0.75
        elif topic.status == "in_progress":
            score_sum += 0.4
    course.current_progress = int(round((score_sum / len(topics)) * 100))


def _serialize_exam(exam: Exam, reference_date: Optional[date] = None) -> ExamRead:
    today = reference_date or date.today()
    exam_day = exam.exam_date.date()
    days_remaining = (exam_day - today).days
    course = exam.course
    return ExamRead(
        id=exam.id,
        course_id=exam.course_id,
        title=exam.title,
        exam_type=exam.exam_type,  # type: ignore[arg-type]
        exam_date=exam.exam_date,
        location=exam.location,
        weight_percent=exam.weight_percent,
        score=exam.score,
        status=exam.status,  # type: ignore[arg-type]
        topics_json=exam.topics_json,
        course_code=course.code if course else "",
        course_name=course.name if course else "",
        course_color_token=course.color_token if course else "indigo",
        course_progress=course.current_progress if course else 0,
        days_remaining=days_remaining,
        created_at=exam.created_at,
        updated_at=exam.updated_at,
    )


def _serialize_study_session(session: StudySession) -> StudySessionRead:
    return StudySessionRead(
        id=session.id,
        course_id=session.course_id,
        task_id=session.task_id,
        course_code=session.course.code if session.course else None,
        course_name=session.course.name if session.course else None,
        task_title=session.task.title if session.task else None,
        session_date=session.session_date,
        started_at=session.started_at,
        ended_at=session.ended_at,
        duration_minutes=session.duration_minutes,
        technique=session.technique,  # type: ignore[arg-type]
        focus_rating=session.focus_rating,
        topic=session.topic,
        notes=session.notes,
        created_at=session.created_at,
        updated_at=session.updated_at,
    )


# ---------------------------------------------------------------------------
# Courses CRUD
# ---------------------------------------------------------------------------
def list_courses(db: Session) -> list[CourseRead]:
    courses = list(
        db.execute(
            select(Course)
            .options(selectinload(Course.topics))
            .order_by(Course.is_resit.desc(), Course.code.asc(), Course.id.asc())
        ).scalars()
    )
    return [CourseRead.model_validate(c) for c in courses]


def get_course_or_404(db: Session, course_id: int) -> Course:
    course = db.execute(
        select(Course)
        .options(selectinload(Course.topics))
        .where(Course.id == course_id)
    ).scalar_one_or_none()
    if course is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ders bulunamadı.",
        )
    return course


def create_course(db: Session, payload: CourseCreate) -> CourseRead:
    course = Course(
        phase_id=payload.phase_id,
        code=payload.code.strip().upper(),
        name=payload.name.strip(),
        term=payload.term.strip(),
        is_resit=payload.is_resit,
        credits=payload.credits,
        target_grade=payload.target_grade.strip().upper(),
        current_progress=payload.current_progress,
        instructor=payload.instructor.strip() if payload.instructor else None,
        color_token=payload.color_token,
        status=payload.status,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(course)
    db.commit()
    return CourseRead.model_validate(get_course_or_404(db, course.id))


def update_course(db: Session, course_id: int, payload: CourseUpdate) -> CourseRead:
    course = get_course_or_404(db, course_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "code" and isinstance(value, str):
            value = value.strip().upper()
        elif field == "name" and isinstance(value, str):
            value = value.strip()
        elif field == "target_grade" and isinstance(value, str):
            value = value.strip().upper()
        setattr(course, field, value)
    db.commit()
    return CourseRead.model_validate(get_course_or_404(db, course_id))


def delete_course(db: Session, course_id: int) -> None:
    course = get_course_or_404(db, course_id)
    db.delete(course)
    db.commit()


# ---------------------------------------------------------------------------
# Exams CRUD
# ---------------------------------------------------------------------------
def list_exams(db: Session, reference_date: Optional[date] = None) -> list[ExamRead]:
    exams = list(
        db.execute(
            select(Exam)
            .options(selectinload(Exam.course))
            .order_by(Exam.exam_date.asc(), Exam.id.asc())
        ).scalars()
    )
    return [_serialize_exam(exam, reference_date) for exam in exams]


def get_exam_or_404(db: Session, exam_id: int) -> Exam:
    exam = db.execute(
        select(Exam).options(selectinload(Exam.course)).where(Exam.id == exam_id)
    ).scalar_one_or_none()
    if exam is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sınav kaydı bulunamadı.",
        )
    return exam


def create_exam(db: Session, payload: ExamCreate) -> ExamRead:
    get_course_or_404(db, payload.course_id)
    exam_dt = payload.exam_date
    if exam_dt.tzinfo is None:
        exam_dt = exam_dt.replace(tzinfo=timezone.utc)

    exam = Exam(
        course_id=payload.course_id,
        title=payload.title.strip(),
        exam_type=payload.exam_type,
        exam_date=exam_dt,
        location=payload.location.strip() if payload.location else None,
        weight_percent=payload.weight_percent,
        score=payload.score,
        status=payload.status,
        topics_json=payload.topics_json,
    )
    db.add(exam)
    db.commit()
    return _serialize_exam(get_exam_or_404(db, exam.id))


def update_exam(db: Session, exam_id: int, payload: ExamUpdate) -> ExamRead:
    exam = get_exam_or_404(db, exam_id)
    updates = payload.model_dump(exclude_unset=True)
    if "course_id" in updates and updates["course_id"] is not None:
        get_course_or_404(db, updates["course_id"])
    if "exam_date" in updates and updates["exam_date"] is not None:
        dt = updates["exam_date"]
        if dt.tzinfo is None:
            updates["exam_date"] = dt.replace(tzinfo=timezone.utc)
    for field, value in updates.items():
        if field == "title" and isinstance(value, str):
            value = value.strip()
        setattr(exam, field, value)
    db.commit()
    return _serialize_exam(get_exam_or_404(db, exam_id))


def delete_exam(db: Session, exam_id: int) -> None:
    exam = get_exam_or_404(db, exam_id)
    db.delete(exam)
    db.commit()


# ---------------------------------------------------------------------------
# Exam Topics CRUD
# ---------------------------------------------------------------------------
def list_course_topics(db: Session, course_id: int) -> list[ExamTopicRead]:
    get_course_or_404(db, course_id)
    topics = list(
        db.execute(
            select(ExamTopic)
            .where(ExamTopic.course_id == course_id)
            .order_by(ExamTopic.sort_order.asc(), ExamTopic.id.asc())
        ).scalars()
    )
    return [ExamTopicRead.model_validate(t) for t in topics]


def get_topic_or_404(db: Session, topic_id: int) -> ExamTopic:
    topic = db.get(ExamTopic, topic_id)
    if topic is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ders konusu bulunamadı.",
        )
    return topic


def create_topic(
    db: Session, course_id: int, payload: ExamTopicCreate
) -> ExamTopicRead:
    course = get_course_or_404(db, course_id)
    topic = ExamTopic(
        course_id=course_id,
        exam_id=payload.exam_id,
        title=payload.title.strip(),
        status=payload.status,
        solved_past_paper=payload.solved_past_paper,
        notes=payload.notes.strip() if payload.notes else None,
        sort_order=payload.sort_order,
    )
    db.add(topic)
    db.flush()
    _recalculate_course_progress(db, course)
    db.commit()
    db.refresh(topic)
    return ExamTopicRead.model_validate(topic)


def update_topic(
    db: Session, topic_id: int, payload: ExamTopicUpdate
) -> ExamTopicRead:
    topic = get_topic_or_404(db, topic_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "title" and isinstance(value, str):
            value = value.strip()
        elif field == "notes" and isinstance(value, str):
            value = value.strip() or None
        setattr(topic, field, value)

    course = db.get(Course, topic.course_id)
    if course is not None:
        _recalculate_course_progress(db, course)
    db.commit()
    db.refresh(topic)
    return ExamTopicRead.model_validate(topic)


def toggle_topic_past_paper(db: Session, topic_id: int) -> ExamTopicRead:
    topic = get_topic_or_404(db, topic_id)
    topic.solved_past_paper = not topic.solved_past_paper
    db.commit()
    db.refresh(topic)
    return ExamTopicRead.model_validate(topic)


def delete_topic(db: Session, topic_id: int) -> None:
    topic = get_topic_or_404(db, topic_id)
    course = db.get(Course, topic.course_id)
    db.delete(topic)
    db.flush()
    if course is not None:
        _recalculate_course_progress(db, course)
    db.commit()


# ---------------------------------------------------------------------------
# Focus / Study Sessions (Modül 8)
# ---------------------------------------------------------------------------
def create_study_session(
    db: Session, payload: StudySessionCreate
) -> StudySessionRead:
    if payload.course_id is not None:
        get_course_or_404(db, payload.course_id)
    if payload.task_id is not None and db.get(Task, payload.task_id) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bağlanmak istenen görev bulunamadı.",
        )

    ended = payload.completed_at or datetime.now(timezone.utc)
    if ended.tzinfo is None:
        ended = ended.replace(tzinfo=timezone.utc)
    started = ended - timedelta(minutes=payload.duration_minutes)
    session_day = payload.session_date or ended.date()

    session = StudySession(
        course_id=payload.course_id,
        task_id=payload.task_id,
        session_date=session_day,
        started_at=started,
        ended_at=ended,
        duration_minutes=payload.duration_minutes,
        technique=payload.technique,
        focus_rating=payload.focus_rating,
        topic=payload.topic.strip() if payload.topic else None,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(session)
    db.commit()

    loaded = db.execute(
        select(StudySession)
        .options(selectinload(StudySession.course), selectinload(StudySession.task))
        .where(StudySession.id == session.id)
    ).scalar_one()
    return _serialize_study_session(loaded)


def delete_study_session(db: Session, session_id: int) -> None:
    session = db.get(StudySession, session_id)
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Çalışma oturumu bulunamadı.",
        )
    db.delete(session)
    db.commit()


def get_study_session_summary(
    db: Session, target_date: date
) -> StudySessionSummaryResponse:
    """Return daily total, 7-day weekly total, per-course distribution, and today's sessions."""
    week_start = target_date - timedelta(days=6)

    sessions = list(
        db.execute(
            select(StudySession)
            .options(selectinload(StudySession.course), selectinload(StudySession.task))
            .where(StudySession.session_date >= week_start)
            .where(StudySession.session_date <= target_date)
            .order_by(StudySession.started_at.desc(), StudySession.id.desc())
        ).scalars()
    )

    today_sessions = [s for s in sessions if s.session_date == target_date]
    daily_minutes = sum(s.duration_minutes for s in today_sessions)
    weekly_minutes = sum(s.duration_minutes for s in sessions)

    # 7-day breakdown
    minutes_by_day: dict[date, int] = {
        week_start + timedelta(days=offset): 0 for offset in range(7)
    }
    for s in sessions:
        if s.session_date in minutes_by_day:
            minutes_by_day[s.session_date] += s.duration_minutes

    weekly_trend = [
        DailyFocusPoint(
            date=day,
            day_short=_TR_WEEKDAYS_SHORT[day.weekday()],
            minutes=minutes_by_day[day],
        )
        for day in sorted(minutes_by_day.keys())
    ]

    # Course-based weekly distribution
    by_course_map: dict[Optional[int], CourseFocusBreakdown] = {}
    for s in sessions:
        key = s.course_id
        if key not in by_course_map:
            by_course_map[key] = CourseFocusBreakdown(
                course_id=s.course_id,
                course_code=s.course.code if s.course else "GENEL",
                course_name=s.course.name if s.course else "Genel Derin Çalışma",
                color_token=s.course.color_token if s.course else "sage",
                total_minutes=0,
                sessions_count=0,
            )
        entry = by_course_map[key]
        entry.total_minutes += s.duration_minutes
        entry.sessions_count += 1

    by_course = sorted(
        by_course_map.values(),
        key=lambda item: item.total_minutes,
        reverse=True,
    )

    active_phase = db.execute(
        select(Phase).where(Phase.is_active.is_(True)).limit(1)
    ).scalar_one_or_none()
    target_daily_minutes = int(
        round((active_phase.target_focus_hours_daily if active_phase else 4.0) * 60)
    )

    return StudySessionSummaryResponse(
        target_date=target_date,
        daily_minutes=daily_minutes,
        daily_sessions_count=len(today_sessions),
        target_daily_minutes=target_daily_minutes,
        weekly_minutes=weekly_minutes,
        weekly_sessions_count=len(sessions),
        by_course=by_course,
        weekly_trend=weekly_trend,
        today_sessions=[_serialize_study_session(s) for s in today_sessions],
    )
