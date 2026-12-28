"""Business logic service for Mood & Stress (M14), Social/Hobby (M15), and Journaling (M16)."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import utc_now
from app.models import JournalEntry, MoodEntry, SocialEvent
from app.schemas import (
    JournalEntryCreate,
    JournalEntryRead,
    JournalEntryUpdate,
    MoodEntryRead,
    MoodEntryUpsert,
    MoodHistoryResponse,
    MoodTrendPoint,
    SocialEventCreate,
    SocialEventRead,
    SocialEventUpdate,
)

_TR_WEEKDAYS_SHORT = ("Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz")


def serialize_mood(entry: MoodEntry) -> MoodEntryRead:
    """Serialize MoodEntry while keeping stress_level synced with stress_score."""
    return MoodEntryRead(
        id=entry.id,
        entry_date=entry.entry_date,
        mood_score=entry.mood_score,
        energy_score=entry.energy_score,
        stress_score=entry.stress_score,
        stress_level=entry.stress_score,
        clarity_score=entry.clarity_score,
        mood_tag=entry.mood_tag,
        good_thing_note=entry.good_thing_note,
        emotion_tags=entry.emotion_tags,
        trigger_note=entry.trigger_note,
        coping_action=entry.coping_action,
        recorded_at=entry.recorded_at,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
    )


def serialize_social_event(
    event: SocialEvent, reference_date: Optional[date] = None
) -> SocialEventRead:
    today = reference_date or date.today()
    days_remaining = (event.event_date - today).days
    return SocialEventRead(
        id=event.id,
        title=event.title,
        event_date=event.event_date,
        category=event.category,  # type: ignore[arg-type]
        is_post_exam=event.is_post_exam,
        notes=event.notes,
        is_completed=event.is_completed,
        days_remaining=days_remaining,
        created_at=event.created_at,
        updated_at=event.updated_at,
    )


# ---------------------------------------------------------------------------
# Modül 14: Mood & Stress
# ---------------------------------------------------------------------------
def get_mood_history(
    db: Session, days: int = 14, end_date: Optional[date] = None
) -> MoodHistoryResponse:
    safe_days = max(3, min(90, days))
    resolved_end = end_date or date.today()
    start_day = resolved_end - timedelta(days=safe_days - 1)

    rows = list(
        db.execute(
            select(MoodEntry)
            .where(MoodEntry.entry_date >= start_day)
            .where(MoodEntry.entry_date <= resolved_end)
            .order_by(MoodEntry.entry_date.desc(), MoodEntry.recorded_at.desc(), MoodEntry.id.desc())
        ).scalars()
    )

    # Keep the latest check-in per day for the trend line
    latest_by_day: dict[date, MoodEntry] = {}
    for row in rows:
        if row.entry_date not in latest_by_day:
            latest_by_day[row.entry_date] = row

    points: list[MoodTrendPoint] = []
    mood_vals: list[int] = []
    stress_vals: list[int] = []

    for offset in range(safe_days):
        day = start_day + timedelta(days=offset)
        entry = latest_by_day.get(day)
        if entry:
            mood_vals.append(entry.mood_score)
            stress_vals.append(entry.stress_score)
        points.append(
            MoodTrendPoint(
                date=day,
                day_short=_TR_WEEKDAYS_SHORT[day.weekday()],
                day_number=day.day,
                mood_score=entry.mood_score if entry else None,
                stress_level=entry.stress_score if entry else None,
                mood_tag=entry.mood_tag if entry else None,
            )
        )

    return MoodHistoryResponse(
        days_count=safe_days,
        start_date=start_day,
        end_date=resolved_end,
        avg_mood=round(sum(mood_vals) / len(mood_vals), 1) if mood_vals else None,
        avg_stress=round(sum(stress_vals) / len(stress_vals), 1) if stress_vals else None,
        points=points,
        entries=[serialize_mood(r) for r in rows],
    )


def upsert_mood_for_date(
    db: Session, target_date: date, payload: MoodEntryUpsert
) -> MoodEntryRead:
    resolved_stress = (
        payload.stress_level
        if payload.stress_level is not None
        else (payload.stress_score if payload.stress_score is not None else 2)
    )

    existing = db.execute(
        select(MoodEntry)
        .where(MoodEntry.entry_date == target_date)
        .order_by(MoodEntry.id.desc())
        .limit(1)
    ).scalar_one_or_none()

    if existing is None:
        existing = MoodEntry(
            entry_date=target_date,
            recorded_at=utc_now(),
            mood_score=payload.mood_score,
            energy_score=payload.energy_score or 3,
            stress_score=resolved_stress,
            clarity_score=payload.clarity_score,
            mood_tag=payload.mood_tag.strip() if payload.mood_tag else None,
            good_thing_note=(
                payload.good_thing_note.strip() if payload.good_thing_note else None
            ),
            emotion_tags=payload.mood_tag.strip() if payload.mood_tag else None,
            trigger_note=payload.trigger_note.strip() if payload.trigger_note else None,
            coping_action=(
                payload.coping_action.strip() if payload.coping_action else None
            ),
        )
        db.add(existing)
    else:
        existing.recorded_at = utc_now()
        existing.mood_score = payload.mood_score
        existing.stress_score = resolved_stress
        if payload.energy_score is not None:
            existing.energy_score = payload.energy_score
        if payload.clarity_score is not None:
            existing.clarity_score = payload.clarity_score
        existing.mood_tag = payload.mood_tag.strip() if payload.mood_tag else None
        existing.good_thing_note = (
            payload.good_thing_note.strip() if payload.good_thing_note else None
        )
        if existing.mood_tag:
            existing.emotion_tags = existing.mood_tag
        if payload.trigger_note is not None:
            existing.trigger_note = payload.trigger_note.strip() or None
        if payload.coping_action is not None:
            existing.coping_action = payload.coping_action.strip() or None

    db.commit()
    db.refresh(existing)
    return serialize_mood(existing)


def delete_mood(db: Session, mood_id: int) -> None:
    row = db.get(MoodEntry, mood_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ruh hali kaydı bulunamadı.",
        )
    db.delete(row)
    db.commit()


# ---------------------------------------------------------------------------
# Modül 15: Social & Hobby Area
# ---------------------------------------------------------------------------
def list_social_events(
    db: Session,
    category: str = "all",
    upcoming_only: bool = False,
) -> list[SocialEventRead]:
    today = date.today()
    stmt = select(SocialEvent)
    if category and category != "all":
        stmt = stmt.where(SocialEvent.category == category)
    if upcoming_only:
        stmt = stmt.where(SocialEvent.is_completed.is_(False)).where(
            SocialEvent.event_date >= today
        )
    stmt = stmt.order_by(
        SocialEvent.is_completed.asc(),
        SocialEvent.event_date.asc(),
        SocialEvent.id.desc(),
    )
    rows = list(db.execute(stmt).scalars())
    return [serialize_social_event(r, today) for r in rows]


def _get_social_or_404(db: Session, event_id: int) -> SocialEvent:
    event = db.get(SocialEvent, event_id)
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sosyal/hobi etkinliği bulunamadı.",
        )
    return event


def create_social_event(
    db: Session, payload: SocialEventCreate
) -> SocialEventRead:
    event = SocialEvent(
        title=payload.title.strip(),
        event_date=payload.event_date,
        category=payload.category,
        is_post_exam=payload.is_post_exam,
        notes=payload.notes.strip() if payload.notes else None,
        is_completed=payload.is_completed,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return serialize_social_event(event)


def update_social_event(
    db: Session, event_id: int, payload: SocialEventUpdate
) -> SocialEventRead:
    event = _get_social_or_404(db, event_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "title" and isinstance(value, str):
            value = value.strip()
        elif field == "notes" and isinstance(value, str):
            value = value.strip() or None
        setattr(event, field, value)
    db.commit()
    db.refresh(event)
    return serialize_social_event(event)


def toggle_social_event(db: Session, event_id: int) -> SocialEventRead:
    event = _get_social_or_404(db, event_id)
    event.is_completed = not event.is_completed
    db.commit()
    db.refresh(event)
    return serialize_social_event(event)


def delete_social_event(db: Session, event_id: int) -> None:
    event = _get_social_or_404(db, event_id)
    db.delete(event)
    db.commit()


# ---------------------------------------------------------------------------
# Modül 16: Journaling & Brain Dump
# ---------------------------------------------------------------------------
def _tr_lower(text: str) -> str:
    """Turkish-aware case-folding for reliable local SQLite text search."""
    return text.replace("İ", "i").replace("I", "ı").lower()


def list_journal_entries(
    db: Session,
    entry_type: str = "all",
    limit: int = 30,
    query_text: Optional[str] = None,
) -> list[JournalEntryRead]:
    stmt = select(JournalEntry)
    if entry_type and entry_type != "all":
        if entry_type == "daily":
            stmt = stmt.where(
                JournalEntry.entry_type.in_(
                    ["daily", "reset_reflection", "morning_checkin", "evening_review", "gratitude"]
                )
            )
        else:
            stmt = stmt.where(JournalEntry.entry_type == entry_type)

    stmt = stmt.order_by(
        JournalEntry.is_pinned.desc(),
        JournalEntry.entry_date.desc(),
        JournalEntry.id.desc(),
    )

    safe_limit = max(1, min(100, limit))
    if query_text and query_text.strip():
        needle = _tr_lower(query_text.strip())
        candidates = list(db.execute(stmt).scalars())
        rows = [
            r
            for r in candidates
            if needle in _tr_lower(r.title or "") or needle in _tr_lower(r.content)
        ][:safe_limit]
    else:
        rows = list(db.execute(stmt.limit(safe_limit)).scalars())

    return [JournalEntryRead.model_validate(r) for r in rows]


def _get_journal_or_404(db: Session, entry_id: int) -> JournalEntry:
    entry = db.get(JournalEntry, entry_id)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Günlük kaydı bulunamadı.",
        )
    return entry


def create_journal_entry(
    db: Session, payload: JournalEntryCreate
) -> JournalEntryRead:
    entry = JournalEntry(
        entry_date=payload.entry_date or date.today(),
        entry_type=payload.entry_type,
        title=payload.title.strip() if payload.title else None,
        content=payload.content.strip(),
        gratitude_items=payload.gratitude_items.strip() if payload.gratitude_items else None,
        win_of_day=payload.win_of_day.strip() if payload.win_of_day else None,
        tomorrow_intention=(
            payload.tomorrow_intention.strip() if payload.tomorrow_intention else None
        ),
        is_pinned=payload.is_pinned,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return JournalEntryRead.model_validate(entry)


def update_journal_entry(
    db: Session, entry_id: int, payload: JournalEntryUpdate
) -> JournalEntryRead:
    entry = _get_journal_or_404(db, entry_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field in ("title", "gratitude_items", "win_of_day", "tomorrow_intention") and isinstance(
            value, str
        ):
            value = value.strip() or None
        elif field == "content" and isinstance(value, str):
            value = value.strip()
        setattr(entry, field, value)
    db.commit()
    db.refresh(entry)
    return JournalEntryRead.model_validate(entry)


def delete_journal_entry(db: Session, entry_id: int) -> None:
    entry = _get_journal_or_404(db, entry_id)
    db.delete(entry)
    db.commit()
