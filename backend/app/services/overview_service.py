"""Aggregated daily dashboard overview service synced with Phase 2 modules."""

from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    Course,
    DailyBiometric,
    Exam,
    Habit,
    HabitLog,
    JournalEntry,
    MoodEntry,
    NutritionLog,
    Phase,
    SocialEvent,
    StudySession,
    Task,
    WorkoutLog,
)
from app.schemas import (
    DailyMetrics,
    HabitWithStatus,
    JournalEntryRead,
    MoodEntryRead,
    OverviewResponse,
    PhaseRead,
    TaskRead,
    TimeBlockSummaryItem,
    UpcomingExamSummary,
    WeekStripDayResponse,
    WeekStripResponse,
)
from app.services.habit_service import compute_streaks
from app.services.insights_service import evaluate_recommendations
from app.services.journal_service import serialize_mood, serialize_social_event
from app.services.settings_service import get_preferences
from app.services.task_service import TIME_BLOCK_LABELS, TIME_BLOCK_ORDER


def build_daily_overview(db: Session, target_date: date) -> OverviewResponse:
    """Compute a unified snapshot for the Dashboard & Topbar on a given date."""
    phases = list(
        db.execute(
            select(Phase)
            .options(selectinload(Phase.milestones))
            .order_by(Phase.sort_order.asc(), Phase.id.asc())
        ).scalars()
    )
    active_phase = next((p for p in phases if p.is_active), phases[0] if phases else None)

    tasks = list(
        db.execute(
            select(Task)
            .where((Task.due_date == target_date) | (Task.due_date.is_(None)))
            .where(Task.status != "archived")
            .order_by(Task.is_frog.desc(), Task.sort_order.asc(), Task.status.asc(), Task.id.desc())
        ).scalars()
    )
    tasks_completed = sum(1 for t in tasks if t.status == "done")

    # Daily time-block breakdown for Dashboard preview
    time_blocks: list[TimeBlockSummaryItem] = []
    for block in TIME_BLOCK_ORDER:
        block_tasks = [t for t in tasks if (t.time_block or "anytime") == block]
        done_in_block = sum(1 for t in block_tasks if t.status == "done")
        next_open = next((t.title for t in block_tasks if t.status != "done"), None)
        time_blocks.append(
            TimeBlockSummaryItem(
                block=block,
                label=TIME_BLOCK_LABELS[block],
                total=len(block_tasks),
                completed=done_in_block,
                next_task_title=next_open,
            )
        )

    habits = list(
        db.execute(
            select(Habit)
            .where(Habit.is_active.is_(True))
            .order_by(Habit.sort_order.asc(), Habit.id.asc())
        ).scalars()
    )
    habit_ids = [h.id for h in habits]
    habit_logs_today: dict[int, HabitLog] = {}
    completed_dates_by_habit: dict[int, set[date]] = {hid: set() for hid in habit_ids}

    if habit_ids:
        all_logs = list(
            db.execute(
                select(HabitLog).where(
                    HabitLog.habit_id.in_(habit_ids),
                    HabitLog.log_date <= target_date,
                )
            ).scalars()
        )
        for log in all_logs:
            if log.log_date == target_date:
                habit_logs_today[log.habit_id] = log
            if log.is_completed:
                completed_dates_by_habit[log.habit_id].add(log.log_date)

    habits_with_status: list[HabitWithStatus] = []
    top_habit_streak = 0
    for habit in habits:
        log = habit_logs_today.get(habit.id)
        streak, _ = compute_streaks(completed_dates_by_habit[habit.id], target_date)
        if streak > top_habit_streak:
            top_habit_streak = streak
        habits_with_status.append(
            HabitWithStatus(
                id=habit.id,
                title=habit.title,
                icon=habit.icon,
                category=habit.category,
                frequency=habit.frequency,
                target_count=habit.target_count,
                unit=habit.unit,
                color_token=habit.color_token,
                is_completed_today=bool(log and log.is_completed),
                completed_count_today=log.completed_count if log else 0,
                current_streak=streak,
            )
        )
    habits_completed = sum(1 for h in habits_with_status if h.is_completed_today)

    study_minutes = int(
        db.execute(
            select(func.coalesce(func.sum(StudySession.duration_minutes), 0)).where(
                StudySession.session_date == target_date
            )
        ).scalar_one()
    )

    week_start = target_date - timedelta(days=6)
    weekly_study_minutes = int(
        db.execute(
            select(func.coalesce(func.sum(StudySession.duration_minutes), 0))
            .where(StudySession.session_date >= week_start)
            .where(StudySession.session_date <= target_date)
        ).scalar_one()
    )

    today_workouts = list(
        db.execute(
            select(WorkoutLog)
            .where(WorkoutLog.log_date == target_date)
            .order_by(WorkoutLog.is_completed.desc(), WorkoutLog.id.asc())
        ).scalars()
    )
    workout_minutes = sum(w.duration_minutes for w in today_workouts if w.is_completed)
    primary_workout = today_workouts[0] if today_workouts else None
    today_workout_title = primary_workout.title if primary_workout else None
    today_workout_completed = any(w.is_completed for w in today_workouts)
    today_workout_planned = len(today_workouts)

    calories_logged = int(
        db.execute(
            select(func.coalesce(func.sum(NutritionLog.calories), 0)).where(
                NutritionLog.log_date == target_date
            )
        ).scalar_one()
    )

    biometric = db.execute(
        select(DailyBiometric).where(DailyBiometric.log_date == target_date)
    ).scalar_one_or_none()

    latest_mood = db.execute(
        select(MoodEntry)
        .where(MoodEntry.entry_date == target_date)
        .order_by(MoodEntry.recorded_at.desc(), MoodEntry.id.desc())
        .limit(1)
    ).scalar_one_or_none()

    latest_journal = db.execute(
        select(JournalEntry)
        .where(JournalEntry.entry_date == target_date)
        .order_by(JournalEntry.created_at.desc(), JournalEntry.id.desc())
        .limit(1)
    ).scalar_one_or_none()

    if latest_journal is None:
        latest_journal = db.execute(
            select(JournalEntry)
            .order_by(JournalEntry.entry_date.desc(), JournalEntry.id.desc())
            .limit(1)
        ).scalar_one_or_none()

    next_social = db.execute(
        select(SocialEvent)
        .where(SocialEvent.is_completed.is_(False))
        .where(SocialEvent.event_date >= target_date)
        .order_by(SocialEvent.event_date.asc(), SocialEvent.id.asc())
        .limit(1)
    ).scalar_one_or_none()

    exam_rows = db.execute(
        select(Exam, Course)
        .join(Course, Exam.course_id == Course.id)
        .where(Exam.status == "upcoming")
        .order_by(Exam.exam_date.asc())
        .limit(5)
    ).all()

    upcoming_exams: list[UpcomingExamSummary] = []
    for exam, course in exam_rows:
        exam_day = exam.exam_date.date()
        days_remaining = (exam_day - target_date).days
        upcoming_exams.append(
            UpcomingExamSummary(
                id=exam.id,
                course_code=course.code,
                course_name=course.name,
                title=exam.title,
                exam_type=exam.exam_type,
                exam_date=exam.exam_date,
                days_remaining=days_remaining,
                course_progress=course.current_progress,
            )
        )

    prefs = get_preferences(db)
    target_study_minutes = int(
        round((active_phase.target_focus_hours_daily if active_phase else 4.0) * 60)
    )
    target_water_ml = prefs.daily_water_target_ml or (
        active_phase.target_water_ml if active_phase else 2500
    )
    target_sleep_hours = active_phase.target_sleep_hours if active_phase else 7.5
    target_calories = active_phase.target_calories if active_phase else 2200

    # Aktif faz kalan gün ve ilerleme yüzdesi (Modül 17)
    active_phase_days_remaining: int | None = None
    active_phase_progress_percent = 0
    if active_phase and active_phase.start_date and active_phase.end_date:
        total_days = max(1, (active_phase.end_date - active_phase.start_date).days + 1)
        if target_date < active_phase.start_date:
            active_phase_days_remaining = (active_phase.end_date - target_date).days
            active_phase_progress_percent = 0
        elif target_date > active_phase.end_date:
            active_phase_days_remaining = 0
            active_phase_progress_percent = 100
        else:
            elapsed = (target_date - active_phase.start_date).days + 1
            active_phase_days_remaining = max(0, (active_phase.end_date - target_date).days)
            active_phase_progress_percent = min(
                100, int(round((elapsed / total_days) * 100))
            )

    insights = evaluate_recommendations(db, target_date)

    water_ml = biometric.water_ml if biometric else 0
    water_percent = (
        min(100, int(round((water_ml / target_water_ml) * 100))) if target_water_ml > 0 else 0
    )

    metrics = DailyMetrics(
        tasks_completed=tasks_completed,
        tasks_total=len(tasks),
        habits_completed=habits_completed,
        habits_total=len(habits_with_status),
        top_habit_streak=top_habit_streak,
        study_minutes=study_minutes,
        weekly_study_minutes=weekly_study_minutes,
        target_study_minutes=target_study_minutes,
        water_ml=water_ml,
        target_water_ml=target_water_ml,
        water_percent=water_percent,
        sleep_hours=biometric.sleep_hours if biometric else None,
        sleep_quality=biometric.sleep_quality if biometric else None,
        biometric_energy_level=biometric.energy_level if biometric else None,
        target_sleep_hours=target_sleep_hours,
        workout_minutes=workout_minutes,
        today_workout_title=today_workout_title,
        today_workout_completed=today_workout_completed,
        today_workout_planned=today_workout_planned,
        calories_logged=calories_logged,
        target_calories=target_calories,
        latest_mood_score=latest_mood.mood_score if latest_mood else None,
        latest_mood_tag=latest_mood.mood_tag if latest_mood else None,
        latest_energy_score=latest_mood.energy_score if latest_mood else None,
        latest_stress_score=latest_mood.stress_score if latest_mood else None,
    )

    return OverviewResponse(
        target_date=target_date,
        active_phase=PhaseRead.model_validate(active_phase) if active_phase else None,
        active_phase_days_remaining=active_phase_days_remaining,
        active_phase_progress_percent=active_phase_progress_percent,
        phases=[PhaseRead.model_validate(p) for p in phases],
        metrics=metrics,
        time_blocks=time_blocks,
        tasks=[TaskRead.model_validate(t) for t in tasks],
        habits=habits_with_status,
        upcoming_exams=upcoming_exams,
        next_exam=upcoming_exams[0] if upcoming_exams else None,
        latest_mood=serialize_mood(latest_mood) if latest_mood else None,
        latest_journal=(
            JournalEntryRead.model_validate(latest_journal) if latest_journal else None
        ),
        next_social_event=(
            serialize_social_event(next_social, target_date) if next_social else None
        ),
        insights=insights,
        preferences=prefs,
        is_seeded=len(phases) > 0,
    )


_WEEKDAY_SHORT_TR: tuple[str, ...] = ("Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz")
_MONTH_SHORT_TR: tuple[str, ...] = (
    "",
    "Oca",
    "Şub",
    "Mar",
    "Nis",
    "May",
    "Haz",
    "Tem",
    "Ağu",
    "Eyl",
    "Eki",
    "Kas",
    "Ara",
)


def _format_week_label_tr(week_start: date, week_end: date) -> str:
    """Türkçe kısa hafta aralığı etiketi üret (örn. '28 Ara – 3 Oca' veya '5 – 11 Oca')."""
    start_month = _MONTH_SHORT_TR[week_start.month]
    end_month = _MONTH_SHORT_TR[week_end.month]
    if week_start.month == week_end.month:
        return f"{week_start.day} {start_month} – {week_end.day} {end_month}"
    return f"{week_start.day} {start_month} – {week_end.day} {end_month}"


def build_week_strip(db: Session, target_date: date) -> WeekStripResponse:
    """Pazartesi–Pazar 7 günlük şerit özetini N+1 sorgu olmadan tek geçişte hesaplar."""
    week_start = target_date - timedelta(days=target_date.weekday())
    week_end = week_start + timedelta(days=6)
    today = date.today()

    # 1. Haftanın görevleri (arşivlenmemiş, due_date hafta aralığında)
    week_tasks = list(
        db.execute(
            select(Task.due_date, Task.status)
            .where(Task.due_date.is_not(None))
            .where(Task.due_date >= week_start)
            .where(Task.due_date <= week_end)
            .where(Task.status != "archived")
        ).all()
    )
    tasks_total_by_day: dict[date, int] = {}
    tasks_done_by_day: dict[date, int] = {}
    for due_date_val, status_val in week_tasks:
        if due_date_val is None:
            continue
        tasks_total_by_day[due_date_val] = tasks_total_by_day.get(due_date_val, 0) + 1
        if status_val == "done":
            tasks_done_by_day[due_date_val] = tasks_done_by_day.get(due_date_val, 0) + 1

    # 2. Aktif alışkanlıklar ve hafta içi tamamlanma kayıtları
    active_habit_ids = list(
        db.execute(select(Habit.id).where(Habit.is_active.is_(True))).scalars()
    )
    habits_total = len(active_habit_ids)
    habits_done_by_day: dict[date, set[int]] = {}
    if active_habit_ids:
        habit_logs = db.execute(
            select(HabitLog.log_date, HabitLog.habit_id)
            .where(HabitLog.habit_id.in_(active_habit_ids))
            .where(HabitLog.log_date >= week_start)
            .where(HabitLog.log_date <= week_end)
            .where(HabitLog.is_completed.is_(True))
        ).all()
        for log_day, hid in habit_logs:
            habits_done_by_day.setdefault(log_day, set()).add(int(hid))

    # 3. Haftanın planlı veya tamamlanmış antrenmanları
    week_workouts = db.execute(
        select(WorkoutLog.log_date, WorkoutLog.scheduled_date, WorkoutLog.is_completed).where(
            ((WorkoutLog.log_date >= week_start) & (WorkoutLog.log_date <= week_end))
            | (
                WorkoutLog.scheduled_date.is_not(None)
                & (WorkoutLog.scheduled_date >= week_start)
                & (WorkoutLog.scheduled_date <= week_end)
            )
        )
    ).all()
    workout_planned_days: set[date] = set()
    workout_completed_days: set[date] = set()
    for log_day, sched_day, is_done in week_workouts:
        effective_day = sched_day or log_day
        if week_start <= effective_day <= week_end:
            workout_planned_days.add(effective_day)
            if is_done:
                workout_completed_days.add(effective_day)

    # 4. Haftanın ruh hali kayıtları (her gün için en güncel puan)
    week_moods = db.execute(
        select(MoodEntry.entry_date, MoodEntry.mood_score)
        .where(MoodEntry.entry_date >= week_start)
        .where(MoodEntry.entry_date <= week_end)
        .order_by(MoodEntry.recorded_at.asc(), MoodEntry.id.asc())
    ).all()
    mood_by_day: dict[date, int] = {}
    for entry_day, score in week_moods:
        mood_by_day[entry_day] = int(score)

    # 5. Pazartesi -> Pazar gün kartlarını derle
    days: list[WeekStripDayResponse] = []
    week_total_units = 0
    week_done_units = 0

    for offset in range(7):
        current_day = week_start + timedelta(days=offset)
        t_total = tasks_total_by_day.get(current_day, 0)
        t_done = tasks_done_by_day.get(current_day, 0)
        h_done = len(habits_done_by_day.get(current_day, set()))

        day_total = t_total + habits_total
        day_done = t_done + h_done
        day_pct = int(round((day_done / day_total) * 100)) if day_total > 0 else 0

        week_total_units += day_total
        week_done_units += day_done

        days.append(
            WeekStripDayResponse(
                date=current_day,
                day_short=_WEEKDAY_SHORT_TR[offset],
                day_num=current_day.day,
                is_today=current_day == today,
                is_selected=current_day == target_date,
                tasks_total=t_total,
                tasks_completed=t_done,
                habits_total=habits_total,
                habits_completed=h_done,
                has_workout_planned=current_day in workout_planned_days,
                workout_completed=current_day in workout_completed_days,
                mood_score=mood_by_day.get(current_day),
                completion_pct=min(100, max(0, day_pct)),
            )
        )

    week_pct = (
        int(round((week_done_units / week_total_units) * 100))
        if week_total_units > 0
        else 0
    )

    return WeekStripResponse(
        week_label=_format_week_label_tr(week_start, week_end),
        week_start=week_start,
        week_end=week_end,
        week_completion_pct=min(100, max(0, week_pct)),
        days=days,
    )
