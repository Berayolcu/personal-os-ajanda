"""Phase & Milestone management API router (Modül 5)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas import (
    PhaseCreate,
    PhaseMilestoneCreate,
    PhaseMilestoneRead,
    PhaseRead,
    PhaseUpdate,
)
from app.services import phase_service

router = APIRouter(tags=["Phases & Milestones"])


@router.get("/phases", response_model=list[PhaseRead], summary="Tüm yaşam fazlarını listele")
def list_phases(db: Session = Depends(get_db)) -> list[PhaseRead]:
    return phase_service.list_phases(db)


@router.post(
    "/phases",
    response_model=PhaseRead,
    status_code=status.HTTP_201_CREATED,
    summary="Yeni yaşam fazı oluştur",
)
def create_phase(payload: PhaseCreate, db: Session = Depends(get_db)) -> PhaseRead:
    return phase_service.create_phase(db, payload)


@router.patch(
    "/phases/{phase_id}",
    response_model=PhaseRead,
    summary="Mevcut fazı güncelle",
)
def update_phase(
    phase_id: int,
    payload: PhaseUpdate,
    db: Session = Depends(get_db),
) -> PhaseRead:
    return phase_service.update_phase(db, phase_id, payload)


@router.delete(
    "/phases/{phase_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Fazı sil",
)
def delete_phase(phase_id: int, db: Session = Depends(get_db)) -> Response:
    phase_service.delete_phase(db, phase_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch(
    "/phases/{phase_id}/activate",
    response_model=PhaseRead,
    summary="Seçilen fazı aktif hale getir",
)
def activate_phase(phase_id: int, db: Session = Depends(get_db)) -> PhaseRead:
    return phase_service.activate_phase(db, phase_id)


@router.post(
    "/phases/{phase_id}/milestones",
    response_model=PhaseMilestoneRead,
    status_code=status.HTTP_201_CREATED,
    summary="Faza yeni kilometre taşı ekle",
)
def create_milestone(
    phase_id: int,
    payload: PhaseMilestoneCreate,
    db: Session = Depends(get_db),
) -> PhaseMilestoneRead:
    return phase_service.create_milestone(db, phase_id, payload)


@router.patch(
    "/milestones/{milestone_id}/toggle",
    response_model=PhaseMilestoneRead,
    summary="Kilometre taşının tamamlanma durumunu değiştir",
)
def toggle_milestone(
    milestone_id: int,
    db: Session = Depends(get_db),
) -> PhaseMilestoneRead:
    return phase_service.toggle_milestone(db, milestone_id)


@router.delete(
    "/milestones/{milestone_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Kilometre taşını sil",
)
def delete_milestone(milestone_id: int, db: Session = Depends(get_db)) -> Response:
    phase_service.delete_milestone(db, milestone_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
