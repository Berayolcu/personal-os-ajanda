"""Core Quick-Add and Hydration endpoints for the App Shell."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models import (
    DailyBiometric,
    JournalEntry,
    MoodEntry,
    Phase,
    StudySession,
    Task,
    WorkoutLog,
)
from app.schemas import (
    QuickAddRequest,
    QuickAddResponse,
    WaterAddRequest,
    WaterAddResponse,
)

router = APIRouter(tags=["Quick Actions"])


@router.post(
    "/wellness/water",
    response_model=WaterAddResponse,
    summary="Günlük su tüketimini hızlı güncelle",
)
def add_water(
    payload: WaterAddRequest,
    db: Session = Depends(get_db),
) -> WaterAddResponse:
    day = payload.target_date or date.today()
    biometric = db.execute(
        select(DailyBiometric).where(DailyBiometric.log_date == day)
    ).scalar_one_or_none()

    if biometric is None:
        biometric = DailyBiometric(log_date=day, water_ml=max(0, payload.delta_ml))
        db.add(biometric)
    else:
        biometric.water_ml = max(0, min(12000, biometric.water_ml + payload.delta_ml))

    db.commit()
    db.refresh(biometric)
    return WaterAddResponse(log_date=biometric.log_date, water_ml=biometric.water_ml)


@router.post(
    "/quick-add",
    response_model=QuickAddResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Ctrl+K / Cmd+K Hızlı Kayıt Ekleme uç noktası",
)
def quick_add(
    payload: QuickAddRequest,
    db: Session = Depends(get_db),
) -> QuickAddResponse:
    """Create a Task, StudySession, Water/Workout entry, or Mood+Journal entry in one action."""
    day = payload.target_date or date.today()
    now_utc = datetime.now(timezone.utc)

    active_phase = db.execute(
        select(Phase).where(Phase.is_active.is_(True)).limit(1)
    ).scalar_one_or_none()

    if payload.kind == "task":
        task = Task(
            phase_id=active_phase.id if active_phase else None,
            title=payload.title.strip(),
            description=payload.notes.strip() if payload.notes else None,
            category=payload.category,
            priority=payload.priority,
            status="todo",
            time_block=payload.time_block,
            due_date=day,
            is_frog=payload.is_frog,
        )
        db.add(task)
        db.commit()
        db.refresh(task)
        return QuickAddResponse(
            kind="task",
            id=task.id,
            summary=f"Görev eklendi: {task.title}",
            created_at=task.created_at,
        )

    if payload.kind == "study":
        session_entry = StudySession(
            session_date=day,
            started_at=now_utc - timedelta(minutes=payload.duration_minutes),
            ended_at=now_utc,
            duration_minutes=payload.duration_minutes,
            technique=payload.technique,
            focus_rating=payload.focus_rating,
            topic=payload.title.strip(),
            notes=payload.notes.strip() if payload.notes else None,
        )
        db.add(session_entry)
        db.commit()
        db.refresh(session_entry)
        return QuickAddResponse(
            kind="study",
            id=session_entry.id,
            summary=f"{session_entry.duration_minutes} dk çalışma kaydedildi: {session_entry.topic}",
            created_at=session_entry.created_at,
        )

    if payload.kind == "wellness":
        if payload.wellness_mode == "water":
            biometric = db.execute(
                select(DailyBiometric).where(DailyBiometric.log_date == day)
            ).scalar_one_or_none()
            if biometric is None:
                biometric = DailyBiometric(log_date=day, water_ml=payload.water_delta_ml)
                db.add(biometric)
            else:
                biometric.water_ml = min(12000, biometric.water_ml + payload.water_delta_ml)
            db.commit()
            db.refresh(biometric)
            return QuickAddResponse(
                kind="wellness",
                id=biometric.id,
                summary=f"+{payload.water_delta_ml} ml su eklendi (Toplam: {biometric.water_ml} ml)",
                created_at=biometric.updated_at,
            )

        workout = WorkoutLog(
            log_date=day,
            title=payload.title.strip(),
            workout_type=payload.workout_type,
            duration_minutes=payload.duration_minutes,
            intensity="moderate",
            notes=payload.notes.strip() if payload.notes else None,
        )
        db.add(workout)
        db.commit()
        db.refresh(workout)
        return QuickAddResponse(
            kind="wellness",
            id=workout.id,
            summary=f"Antrenman kaydedildi: {workout.title} ({workout.duration_minutes} dk)",
            created_at=workout.created_at,
        )

    mood = MoodEntry(
        entry_date=day,
        recorded_at=now_utc,
        mood_score=payload.mood_score,
        energy_score=payload.energy_score,
        stress_score=payload.stress_score,
    )
    journal = JournalEntry(
        entry_date=day,
        entry_type="reset_reflection",
        title=payload.title.strip(),
        content=(payload.notes.strip() if payload.notes else payload.title.strip()),
    )
    db.add_all([mood, journal])
    db.commit()
    db.refresh(journal)
    return QuickAddResponse(
        kind="journal",
        id=journal.id,
        summary=f"Mental not & duygu check-in kaydedildi ({payload.mood_score}/5)",
        created_at=journal.created_at,
    )
