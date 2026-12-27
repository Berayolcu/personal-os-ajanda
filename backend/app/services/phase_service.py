"""Business logic service for Life Phases and Phase Milestones (Modül 5)."""

from __future__ import annotations

import re

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import utc_now
from app.models import Phase, PhaseMilestone
from app.schemas import (
    PhaseCreate,
    PhaseMilestoneCreate,
    PhaseMilestoneRead,
    PhaseRead,
    PhaseUpdate,
)

_TR_MAP = str.maketrans(
    {
        "ç": "c",
        "ğ": "g",
        "ı": "i",
        "ö": "o",
        "ş": "s",
        "ü": "u",
        "Ç": "c",
        "Ğ": "g",
        "İ": "i",
        "Ö": "o",
        "Ş": "s",
        "Ü": "u",
    }
)


def _slugify(value: str) -> str:
    ascii_text = value.translate(_TR_MAP).lower()
    cleaned = re.sub(r"[^a-z0-9]+", "-", ascii_text).strip("-")
    return cleaned[:56] or "faz"


def _unique_slug(db: Session, base_text: str) -> str:
    base = _slugify(base_text)
    candidate = base
    suffix = 2
    while db.execute(select(Phase.id).where(Phase.slug == candidate)).scalar_one_or_none():
        candidate = f"{base}-{suffix}"
        suffix += 1
    return candidate


def list_phases(db: Session) -> list[PhaseRead]:
    phases = list(
        db.execute(
            select(Phase)
            .options(selectinload(Phase.milestones))
            .order_by(Phase.sort_order.asc(), Phase.id.asc())
        ).scalars()
    )
    return [PhaseRead.model_validate(phase) for phase in phases]


def get_phase_or_404(db: Session, phase_id: int) -> Phase:
    phase = db.execute(
        select(Phase)
        .options(selectinload(Phase.milestones))
        .where(Phase.id == phase_id)
    ).scalar_one_or_none()
    if phase is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Belirtilen faz bulunamadı.",
        )
    return phase


def create_phase(db: Session, payload: PhaseCreate) -> PhaseRead:
    slug = _unique_slug(db, payload.slug or payload.name)
    max_order = db.execute(select(func.coalesce(func.max(Phase.sort_order), 0))).scalar_one()

    if payload.is_active:
        for existing in db.execute(select(Phase)).scalars().all():
            existing.is_active = False

    phase = Phase(
        slug=slug,
        code=payload.code.strip().upper(),
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        color_token=payload.color_token,
        icon=payload.icon,
        start_date=payload.start_date,
        end_date=payload.end_date,
        is_active=payload.is_active,
        sort_order=payload.sort_order if payload.sort_order > 0 else int(max_order) + 1,
        target_focus_hours_daily=payload.target_focus_hours_daily,
        target_sleep_hours=payload.target_sleep_hours,
        target_water_ml=payload.target_water_ml,
        target_calories=payload.target_calories,
    )
    db.add(phase)
    db.commit()
    return PhaseRead.model_validate(get_phase_or_404(db, phase.id))


def update_phase(db: Session, phase_id: int, payload: PhaseUpdate) -> PhaseRead:
    phase = get_phase_or_404(db, phase_id)
    updates = payload.model_dump(exclude_unset=True)

    if updates.get("is_active") is True:
        for other in db.execute(select(Phase)).scalars().all():
            other.is_active = other.id == phase_id

    for field, value in updates.items():
        if field == "code" and isinstance(value, str):
            value = value.strip().upper()
        elif field == "name" and isinstance(value, str):
            value = value.strip()
        setattr(phase, field, value)

    db.commit()
    return PhaseRead.model_validate(get_phase_or_404(db, phase_id))


def delete_phase(db: Session, phase_id: int) -> None:
    phase = get_phase_or_404(db, phase_id)
    was_active = phase.is_active
    db.delete(phase)
    db.flush()

    if was_active:
        replacement = db.execute(
            select(Phase).order_by(Phase.sort_order.asc(), Phase.id.asc()).limit(1)
        ).scalar_one_or_none()
        if replacement is not None:
            replacement.is_active = True

    db.commit()


def activate_phase(db: Session, phase_id: int) -> PhaseRead:
    target = get_phase_or_404(db, phase_id)
    for phase in db.execute(select(Phase)).scalars().all():
        phase.is_active = phase.id == phase_id
    db.commit()
    return PhaseRead.model_validate(get_phase_or_404(db, target.id))


def create_milestone(
    db: Session, phase_id: int, payload: PhaseMilestoneCreate
) -> PhaseMilestoneRead:
    get_phase_or_404(db, phase_id)
    milestone = PhaseMilestone(
        phase_id=phase_id,
        title=payload.title.strip(),
        due_date=payload.due_date,
        is_completed=payload.is_completed,
        completed_at=utc_now() if payload.is_completed else None,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(milestone)
    db.commit()
    db.refresh(milestone)
    return PhaseMilestoneRead.model_validate(milestone)


def toggle_milestone(db: Session, milestone_id: int) -> PhaseMilestoneRead:
    milestone = db.get(PhaseMilestone, milestone_id)
    if milestone is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kilometre taşı bulunamadı.",
        )
    milestone.is_completed = not milestone.is_completed
    milestone.completed_at = utc_now() if milestone.is_completed else None
    db.commit()
    db.refresh(milestone)
    return PhaseMilestoneRead.model_validate(milestone)


def delete_milestone(db: Session, milestone_id: int) -> None:
    milestone = db.get(PhaseMilestone, milestone_id)
    if milestone is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kilometre taşı bulunamadı.",
        )
    db.delete(milestone)
    db.commit()
