"""Business logic service for Time-Blocked Daily Agenda Tasks (Modül 6)."""

from __future__ import annotations

from datetime import date

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import utc_now
from app.models import Phase, Task
from app.schemas import (
    TaskBlocksResponse,
    TaskCreate,
    TaskMoveRequest,
    TaskRead,
    TaskUpdate,
)
from app.schemas.task import TimeBlock

TIME_BLOCK_ORDER: tuple[TimeBlock, ...] = (
    "morning",
    "midday",
    "afternoon",
    "evening",
    "anytime",
)

TIME_BLOCK_LABELS: dict[TimeBlock, str] = {
    "morning": "Sabah (Reset)",
    "midday": "Öğle (Odak)",
    "afternoon": "Akşamüstü (Hareket)",
    "evening": "Akşam (Kapanış)",
    "anytime": "Herhangi Bir Zaman",
}


def get_task_or_404(db: Session, task_id: int) -> Task:
    task = db.get(Task, task_id)
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Görev bulunamadı.",
        )
    return task


def list_tasks_by_blocks(db: Session, target_date: date) -> TaskBlocksResponse:
    """Return all non-archived tasks for target_date grouped by time blocks."""
    rows = list(
        db.execute(
            select(Task)
            .where((Task.due_date == target_date) | (Task.due_date.is_(None)))
            .where(Task.status != "archived")
            .order_by(
                Task.is_frog.desc(),
                Task.sort_order.asc(),
                Task.status.asc(),
                Task.id.desc(),
            )
        ).scalars()
    )

    blocks: dict[TimeBlock, list[TaskRead]] = {block: [] for block in TIME_BLOCK_ORDER}
    serialized: list[TaskRead] = []

    for row in rows:
        item = TaskRead.model_validate(row)
        serialized.append(item)
        block_key: TimeBlock = (
            item.time_block if item.time_block in blocks else "anytime"
        )
        blocks[block_key].append(item)

    completed_count = sum(1 for t in serialized if t.status == "done")
    return TaskBlocksResponse(
        target_date=target_date,
        total=len(serialized),
        completed=completed_count,
        blocks=blocks,
        tasks=serialized,
    )


def create_task(db: Session, payload: TaskCreate) -> TaskRead:
    phase_id = payload.phase_id
    if phase_id is None:
        active_phase = db.execute(
            select(Phase).where(Phase.is_active.is_(True)).limit(1)
        ).scalar_one_or_none()
        phase_id = active_phase.id if active_phase else None

    task = Task(
        phase_id=phase_id,
        course_id=payload.course_id,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        category=payload.category,
        priority=payload.priority,
        status=payload.status,
        time_block=payload.time_block,
        sort_order=payload.sort_order,
        due_date=payload.due_date or date.today(),
        scheduled_time=payload.scheduled_time,
        estimated_minutes=payload.estimated_minutes,
        energy_level=payload.energy_level,
        is_frog=payload.is_frog,
        completed_at=utc_now() if payload.status == "done" else None,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return TaskRead.model_validate(task)


def update_task(db: Session, task_id: int, payload: TaskUpdate) -> TaskRead:
    task = get_task_or_404(db, task_id)
    updates = payload.model_dump(exclude_unset=True)

    for field, value in updates.items():
        if field == "title" and isinstance(value, str):
            value = value.strip()
        elif field == "description" and isinstance(value, str):
            value = value.strip() or None
        setattr(task, field, value)

    if "status" in updates:
        task.completed_at = utc_now() if task.status == "done" else None

    db.commit()
    db.refresh(task)
    return TaskRead.model_validate(task)


def move_task(db: Session, task_id: int, payload: TaskMoveRequest) -> TaskRead:
    task = get_task_or_404(db, task_id)
    task.time_block = payload.time_block
    if payload.due_date is not None:
        task.due_date = payload.due_date
    if payload.sort_order is not None:
        task.sort_order = payload.sort_order
    db.commit()
    db.refresh(task)
    return TaskRead.model_validate(task)


def toggle_task(db: Session, task_id: int) -> TaskRead:
    task = get_task_or_404(db, task_id)
    if task.status == "done":
        task.status = "todo"
        task.completed_at = None
    else:
        task.status = "done"
        task.completed_at = utc_now()
    db.commit()
    db.refresh(task)
    return TaskRead.model_validate(task)


def delete_task(db: Session, task_id: int) -> None:
    task = get_task_or_404(db, task_id)
    db.delete(task)
    db.commit()
