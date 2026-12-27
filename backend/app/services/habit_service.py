"""Business logic service for Habit Tracker, 7-day Matrix, and Streak Engine (Modül 9)."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Habit, HabitLog, Phase
from app.schemas import (
    HabitCreate,
    HabitDayCell,
    HabitRead,
    HabitUpdate,
    HabitWeeklyDayHeader,
    HabitWeeklyItem,
    HabitWeeklyMatrixResponse,
    HabitWithStatus,
)

_TR_WEEKDAYS_SHORT = ("Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz")


def compute_streaks(
    completed_dates: set[date], reference_date: date
) -> tuple[int, int]:
    """Compute (current_streak, longest_streak) up to reference_date."""
    if not completed_dates:
        return 0, 0

    # Current streak: if today is done count back from today; else allow active streak ending yesterday
    cursor = reference_date
    if cursor not in completed_dates and (cursor - timedelta(days=1)) in completed_dates:
        cursor = cursor - timedelta(days=1)

    current_streak = 0
    while cursor in completed_dates:
        current_streak += 1
        cursor -= timedelta(days=1)

    # Longest streak across all logged completed days
    sorted_days = sorted(completed_dates)
    longest_streak = 1
    run = 1
    for idx in range(1, len(sorted_days)):
        if (sorted_days[idx] - sorted_days[idx - 1]).days == 1:
            run += 1
            if run > longest_streak:
                longest_streak = run
        else:
            run = 1

    return current_streak, longest_streak


def get_habit_or_404(db: Session, habit_id: int) -> Habit:
    habit = db.get(Habit, habit_id)
    if habit is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Alışkanlık bulunamadı.",
        )
    return habit


def list_habits(db: Session, include_archived: bool = False) -> list[HabitRead]:
    stmt = select(Habit)
    if not include_archived:
        stmt = stmt.where(Habit.is_active.is_(True))
    stmt = stmt.order_by(Habit.is_active.desc(), Habit.sort_order.asc(), Habit.id.asc())
    rows = list(db.execute(stmt).scalars())
    return [HabitRead.model_validate(h) for h in rows]


def create_habit(db: Session, payload: HabitCreate) -> HabitRead:
    phase_id = payload.phase_id
    if phase_id is None:
        active_phase = db.execute(
            select(Phase).where(Phase.is_active.is_(True)).limit(1)
        ).scalar_one_or_none()
        phase_id = active_phase.id if active_phase else None

    max_order = db.execute(select(func.coalesce(func.max(Habit.sort_order), 0))).scalar_one()

    habit = Habit(
        phase_id=phase_id,
        title=payload.title.strip(),
        icon=payload.icon,
        category=payload.category,
        frequency=payload.frequency,
        target_count=payload.target_count,
        unit=payload.unit.strip() if payload.unit else None,
        color_token=payload.color_token,
        is_active=payload.is_active,
        sort_order=payload.sort_order if payload.sort_order > 0 else int(max_order) + 1,
    )
    db.add(habit)
    db.commit()
    db.refresh(habit)
    return HabitRead.model_validate(habit)


def update_habit(db: Session, habit_id: int, payload: HabitUpdate) -> HabitRead:
    habit = get_habit_or_404(db, habit_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "title" and isinstance(value, str):
            value = value.strip()
        setattr(habit, field, value)
    db.commit()
    db.refresh(habit)
    return HabitRead.model_validate(habit)


def delete_habit(db: Session, habit_id: int) -> None:
    habit = get_habit_or_404(db, habit_id)
    db.delete(habit)
    db.commit()


def toggle_habit_for_date(
    db: Session, habit_id: int, target_date: date
) -> HabitWithStatus:
    habit = get_habit_or_404(db, habit_id)
    log = db.execute(
        select(HabitLog).where(
            HabitLog.habit_id == habit_id,
            HabitLog.log_date == target_date,
        )
    ).scalar_one_or_none()

    if log is None:
        log = HabitLog(
            habit_id=habit_id,
            log_date=target_date,
            completed_count=habit.target_count,
            is_completed=True,
        )
        db.add(log)
    else:
        log.is_completed = not log.is_completed
        log.completed_count = habit.target_count if log.is_completed else 0

    db.commit()

    completed_dates = set(
        db.execute(
            select(HabitLog.log_date).where(
                HabitLog.habit_id == habit_id,
                HabitLog.is_completed.is_(True),
            )
        ).scalars()
    )
    current_streak, _ = compute_streaks(completed_dates, target_date)

    return HabitWithStatus(
        id=habit.id,
        title=habit.title,
        icon=habit.icon,
        category=habit.category,
        frequency=habit.frequency,
        target_count=habit.target_count,
        unit=habit.unit,
        color_token=habit.color_token,
        is_completed_today=log.is_completed,
        completed_count_today=log.completed_count,
        current_streak=current_streak,
    )


def get_weekly_habit_matrix(
    db: Session, end_date: date, include_archived: bool = False
) -> HabitWeeklyMatrixResponse:
    """Build 7-day completion matrix + current/longest streaks for every habit."""
    start_date = end_date - timedelta(days=6)
    window_dates = [start_date + timedelta(days=i) for i in range(7)]
    today = date.today()

    day_headers = [
        HabitWeeklyDayHeader(
            date=d,
            day_short=_TR_WEEKDAYS_SHORT[d.weekday()],
            day_number=d.day,
            is_today=(d == today),
        )
        for d in window_dates
    ]

    stmt = select(Habit)
    if not include_archived:
        stmt = stmt.where(Habit.is_active.is_(True))
    stmt = stmt.order_by(Habit.is_active.desc(), Habit.sort_order.asc(), Habit.id.asc())
    habits = list(db.execute(stmt).scalars())

    habit_ids = [h.id for h in habits]
    logs_by_habit: dict[int, dict[date, HabitLog]] = {hid: {} for hid in habit_ids}
    completed_dates_by_habit: dict[int, set[date]] = {hid: set() for hid in habit_ids}

    if habit_ids:
        all_logs = list(
            db.execute(
                select(HabitLog).where(
                    HabitLog.habit_id.in_(habit_ids),
                    HabitLog.log_date <= end_date,
                )
            ).scalars()
        )
        for log in all_logs:
            if log.is_completed:
                completed_dates_by_habit[log.habit_id].add(log.log_date)
            if start_date <= log.log_date <= end_date:
                logs_by_habit[log.habit_id][log.log_date] = log

    items: list[HabitWeeklyItem] = []
    total_completed_week = 0
    total_possible_week = 0

    for habit in habits:
        current_streak, longest_streak = compute_streaks(
            completed_dates_by_habit[habit.id], end_date
        )
        day_cells: list[HabitDayCell] = []
        weekly_done = 0
        for d in window_dates:
            log = logs_by_habit[habit.id].get(d)
            done = bool(log and log.is_completed)
            if done:
                weekly_done += 1
            day_cells.append(
                HabitDayCell(
                    date=d,
                    is_completed=done,
                    completed_count=log.completed_count if log else 0,
                )
            )

        if habit.is_active:
            total_completed_week += weekly_done
            total_possible_week += 7

        items.append(
            HabitWeeklyItem(
                id=habit.id,
                title=habit.title,
                icon=habit.icon,
                category=habit.category,
                frequency=habit.frequency,
                target_count=habit.target_count,
                unit=habit.unit,
                color_token=habit.color_token,
                is_active=habit.is_active,
                current_streak=current_streak,
                longest_streak=longest_streak,
                weekly_completed=weekly_done,
                completion_rate=int(round((weekly_done / 7) * 100)),
                days=day_cells,
            )
        )

    return HabitWeeklyMatrixResponse(
        start_date=start_date,
        end_date=end_date,
        days=day_headers,
        habits=items,
        total_completed_week=total_completed_week,
        total_possible_week=total_possible_week,
    )
