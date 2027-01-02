"""Haftalık dijital botanik büyüme puanı ve evre hesaplama servisi (v3.0)."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from typing import Literal, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import DailyBiometric, Habit, HabitLog, Task, WorkoutLog
from app.schemas import BotanicalBreakdown, BotanicalStatusResponse
from app.services.overview_service import _format_week_label_tr
from app.services.settings_service import get_preferences

StageKey = Literal["seed", "sprout", "leafy", "bud", "bloom"]

_STAGE_DEFINITIONS: tuple[tuple[int, int, int, StageKey, str, Optional[int]], ...] = (
    (0, 14, 0, "seed", "Tohum", 15),
    (15, 34, 1, "sprout", "Filiz", 35),
    (35, 59, 2, "leafy", "Yapraklandı", 60),
    (60, 84, 3, "bud", "Tomurcuk", 85),
    (85, 100, 4, "bloom", "Çiçek Açtı ✦", None),
)


def _gentle_message_for_stage(stage: int, growth_score: int) -> str:
    if growth_score == 0:
        return "Toprağın hazır; tek bir su bardağı veya küçük bir alışkanlıkla ilk filiz uyanır ✦"
    if stage == 0:
        return "Tohumun uyandı; acele etmeden atacağın bir küçük adım daha filizi büyütecek ✦"
    if stage == 1:
        return "İlk yeşil filiz göründü! Kendine nazik davranarak bugünkü küçük ritmini sürdür ✦"
    if stage == 2:
        return "Yaprakların güçleniyor; istikrarlı su, hareket ve sakin odak emeğini besliyor ✦"
    if stage == 3:
        return "Tomurcuklar belirdi! Çiçek açmaya çok az kaldı, tatlı tempon harika gidiyor ✦"
    return "Bu hafta çiçeğin tam açtı! Kendine gösterdiğin özenin zarif yansıması seninle ✦"


def compute_botanical_status(
    db: Session,
    target_date: date,
) -> BotanicalStatusResponse:
    """Pazartesi–Pazar haftasındaki gerçek SQLite verilerinden 0–100 büyüme puanı hesaplar."""
    week_start = target_date - timedelta(days=target_date.weekday())
    week_end = week_start + timedelta(days=6)
    week_label = _format_week_label_tr(week_start, week_end)

    # 1. Haftalık tamamlanan alışkanlık check-in'leri (maks. 35 puan)
    active_habit_ids = list(
        db.execute(select(Habit.id).where(Habit.is_active.is_(True))).scalars()
    )
    habits_done = 0
    if active_habit_ids:
        habits_done = int(
            db.execute(
                select(func.count(HabitLog.id))
                .where(HabitLog.habit_id.in_(active_habit_ids))
                .where(HabitLog.log_date >= week_start)
                .where(HabitLog.log_date <= week_end)
                .where(HabitLog.is_completed.is_(True))
            ).scalar_one()
        )
    habit_target = max(7, len(active_habit_ids) * 5) if active_habit_ids else 7
    habit_points = (
        min(35, int(round((habits_done / habit_target) * 35)))
        if habits_done > 0
        else 0
    )

    # 2. Günlük su hedefinin en az %75'ine ulaşılan gün sayısı (maks. 25 puan)
    prefs = get_preferences(db)
    water_target = max(1000, int(prefs.daily_water_target_ml or 2500))
    water_threshold = int(round(water_target * 0.75))
    water_days_met = int(
        db.execute(
            select(func.count(DailyBiometric.id))
            .where(DailyBiometric.log_date >= week_start)
            .where(DailyBiometric.log_date <= week_end)
            .where(DailyBiometric.water_ml >= water_threshold)
        ).scalar_one()
    )
    water_points = min(25, int(round((water_days_met / 5) * 25))) if water_days_met > 0 else 0

    # 3. Haftalık tamamlanan antrenman seansları (maks. 20 puan; 3 seans = tam puan)
    week_workouts = db.execute(
        select(WorkoutLog.id, WorkoutLog.log_date, WorkoutLog.scheduled_date)
        .where(WorkoutLog.is_completed.is_(True))
        .where(
            ((WorkoutLog.log_date >= week_start) & (WorkoutLog.log_date <= week_end))
            | (
                WorkoutLog.scheduled_date.is_not(None)
                & (WorkoutLog.scheduled_date >= week_start)
                & (WorkoutLog.scheduled_date <= week_end)
            )
        )
    ).all()
    workouts_done = sum(
        1
        for _, log_day, sched_day in week_workouts
        if week_start <= (sched_day or log_day) <= week_end
    )
    workout_points = min(20, int(round((workouts_done / 3) * 20))) if workouts_done > 0 else 0

    # 4. Haftalık tamamlanan görevler (maks. 20 puan)
    week_start_dt = datetime.combine(week_start, time.min, tzinfo=timezone.utc)
    week_end_dt = datetime.combine(week_end, time.max, tzinfo=timezone.utc)
    tasks_done = int(
        db.execute(
            select(func.count(Task.id))
            .where(Task.status == "done")
            .where(
                (
                    Task.due_date.is_not(None)
                    & (Task.due_date >= week_start)
                    & (Task.due_date <= week_end)
                )
                | (
                    Task.completed_at.is_not(None)
                    & (Task.completed_at >= week_start_dt)
                    & (Task.completed_at <= week_end_dt)
                )
            )
        ).scalar_one()
    )
    task_points = min(20, int(round((tasks_done / 7) * 20))) if tasks_done > 0 else 0

    growth_score = min(100, max(0, habit_points + water_points + workout_points + task_points))

    stage = 0
    stage_key: StageKey = "seed"
    stage_label = "Tohum"
    next_stage_at: Optional[int] = 15

    for low, high, st_idx, st_key, st_label, nxt in _STAGE_DEFINITIONS:
        if low <= growth_score <= high:
            stage = st_idx
            stage_key = st_key
            stage_label = st_label
            next_stage_at = nxt
            break

    return BotanicalStatusResponse(
        week_label=week_label,
        growth_score=growth_score,
        stage=stage,
        stage_key=stage_key,
        stage_label=stage_label,
        next_stage_at=next_stage_at,
        gentle_message=_gentle_message_for_stage(stage, growth_score),
        breakdown=BotanicalBreakdown(
            habits_done=habits_done,
            water_days_met=water_days_met,
            workouts_done=workouts_done,
            tasks_done=tasks_done,
        ),
    )
