"""Cross-module analytics aggregation service for 7 / 14 / 30 day horizons (Modül 18)."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    DailyBiometric,
    Habit,
    HabitLog,
    MoodEntry,
    StudySession,
    WorkoutLog,
)
from app.schemas import (
    AnalyticsConsistencyMetrics,
    AnalyticsCorrelationPoint,
    AnalyticsCourseShare,
    AnalyticsStudyDay,
    AnalyticsSummaryResponse,
    AnalyticsWorkoutMetrics,
    AnalyticsWorkoutTypeItem,
)
from app.services import settings_service
from app.services.wellness_service import WORKOUT_TYPE_LABELS

_TR_WEEKDAYS_SHORT = ("Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz")


def build_analytics_summary(
    db: Session,
    days: int = 30,
    end_date: Optional[date] = None,
) -> AnalyticsSummaryResponse:
    """Compute cross-domain trends across Study, Workouts, Sleep/Energy/Mood/Stress, Habits & Water."""
    safe_days = max(7, min(90, days))
    resolved_end = end_date or date.today()
    start_day = resolved_end - timedelta(days=safe_days - 1)
    window_dates = [start_day + timedelta(days=i) for i in range(safe_days)]

    prefs = settings_service.get_preferences(db)
    target_water_ml = prefs.daily_water_target_ml

    # 1. Study Sessions & Course Share
    study_rows = list(
        db.execute(
            select(StudySession)
            .options(selectinload(StudySession.course))
            .where(StudySession.session_date >= start_day)
            .where(StudySession.session_date <= resolved_end)
        ).scalars()
    )
    study_by_day: dict[date, int] = {d: 0 for d in window_dates}
    course_minutes: dict[Optional[int], dict[str, Any]] = {}
    for s in study_rows:
        if s.session_date in study_by_day:
            study_by_day[s.session_date] += s.duration_minutes
        key = s.course_id
        if key not in course_minutes:
            course_minutes[key] = {
                "course_id": s.course_id,
                "course_code": s.course.code if s.course else "GENEL",
                "course_name": s.course.name if s.course else "Genel Derin Çalışma",
                "color_token": s.course.color_token if s.course else "sage",
                "total_minutes": 0,
            }
        course_minutes[key]["total_minutes"] += s.duration_minutes

    total_study_minutes = sum(study_by_day.values())
    avg_daily_study_minutes = int(round(total_study_minutes / safe_days))

    study_series = [
        AnalyticsStudyDay(
            date=d,
            day_short=_TR_WEEKDAYS_SHORT[d.weekday()],
            day_number=d.day,
            minutes=study_by_day[d],
        )
        for d in window_dates
    ]

    by_course = [
        AnalyticsCourseShare(
            course_id=item["course_id"],
            course_code=item["course_code"],
            course_name=item["course_name"],
            color_token=item["color_token"],
            total_minutes=item["total_minutes"],
            percent=(
                int(round((item["total_minutes"] / total_study_minutes) * 100))
                if total_study_minutes > 0
                else 0
            ),
        )
        for item in sorted(
            course_minutes.values(), key=lambda x: x["total_minutes"], reverse=True
        )
    ]

    # 2. Workouts Consistency & RPE
    workout_rows = list(
        db.execute(
            select(WorkoutLog)
            .where(WorkoutLog.log_date >= start_day)
            .where(WorkoutLog.log_date <= resolved_end)
        ).scalars()
    )
    completed_workouts = [w for w in workout_rows if w.is_completed]
    workout_total_minutes = sum(w.duration_minutes for w in completed_workouts)
    rpe_vals = [w.perceived_exertion for w in completed_workouts if w.perceived_exertion is not None]
    avg_rpe = round(sum(rpe_vals) / len(rpe_vals), 1) if rpe_vals else None

    type_map: dict[str, AnalyticsWorkoutTypeItem] = {}
    for w in completed_workouts:
        if w.workout_type not in type_map:
            type_map[w.workout_type] = AnalyticsWorkoutTypeItem(
                workout_type=w.workout_type,
                label=WORKOUT_TYPE_LABELS.get(w.workout_type, w.workout_type),
                count=0,
                total_minutes=0,
            )
        type_map[w.workout_type].count += 1
        type_map[w.workout_type].total_minutes += w.duration_minutes

    workouts_metrics = AnalyticsWorkoutMetrics(
        completed_count=len(completed_workouts),
        planned_count=len(workout_rows),
        completion_rate=(
            int(round((len(completed_workouts) / len(workout_rows)) * 100))
            if workout_rows
            else 0
        ),
        total_minutes=workout_total_minutes,
        avg_rpe=avg_rpe,
        by_type=sorted(type_map.values(), key=lambda x: x.total_minutes, reverse=True),
    )

    # 3. Correlation Series (Sleep, Energy, Mood, Stress on aligned date axis)
    bio_by_day = {
        b.log_date: b
        for b in db.execute(
            select(DailyBiometric)
            .where(DailyBiometric.log_date >= start_day)
            .where(DailyBiometric.log_date <= resolved_end)
        ).scalars()
    }
    mood_rows = list(
        db.execute(
            select(MoodEntry)
            .where(MoodEntry.entry_date >= start_day)
            .where(MoodEntry.entry_date <= resolved_end)
            .order_by(MoodEntry.entry_date.desc(), MoodEntry.id.desc())
        ).scalars()
    )
    mood_by_day: dict[date, MoodEntry] = {}
    for m in mood_rows:
        if m.entry_date not in mood_by_day:
            mood_by_day[m.entry_date] = m

    correlation_series: list[AnalyticsCorrelationPoint] = []
    sleep_vals: list[float] = []
    energy_vals: list[int] = []
    mood_vals: list[int] = []
    stress_vals: list[int] = []

    water_sum = 0
    water_logged_days = 0
    hydration_ok_days = 0
    hydration_threshold = int(round(target_water_ml * 0.85))

    for d in window_dates:
        bio = bio_by_day.get(d)
        mood = mood_by_day.get(d)

        s_hours = bio.sleep_hours if bio else None
        e_level = bio.energy_level if (bio and bio.energy_level is not None) else (
            mood.energy_score if mood else None
        )
        m_score = mood.mood_score if mood else None
        st_score = mood.stress_score if mood else None

        if s_hours is not None:
            sleep_vals.append(s_hours)
        if e_level is not None:
            energy_vals.append(e_level)
        if m_score is not None:
            mood_vals.append(m_score)
        if st_score is not None:
            stress_vals.append(st_score)

        if bio and bio.water_ml > 0:
            water_sum += bio.water_ml
            water_logged_days += 1
            if bio.water_ml >= hydration_threshold:
                hydration_ok_days += 1

        correlation_series.append(
            AnalyticsCorrelationPoint(
                date=d,
                day_short=_TR_WEEKDAYS_SHORT[d.weekday()],
                day_number=d.day,
                sleep_hours=s_hours,
                energy_level=e_level,
                mood_score=m_score,
                stress_level=st_score,
            )
        )

    # 4. Habits & Hydration Consistency
    active_habits = list(
        db.execute(select(Habit).where(Habit.is_active.is_(True))).scalars()
    )
    active_habit_ids = [h.id for h in active_habits]
    habits_completed_total = 0
    if active_habit_ids:
        habits_completed_total = len(
            list(
                db.execute(
                    select(HabitLog)
                    .where(HabitLog.habit_id.in_(active_habit_ids))
                    .where(HabitLog.log_date >= start_day)
                    .where(HabitLog.log_date <= resolved_end)
                    .where(HabitLog.is_completed.is_(True))
                ).scalars()
            )
        )
    habits_possible_total = len(active_habit_ids) * safe_days
    habit_completion_rate = (
        int(round((habits_completed_total / habits_possible_total) * 100))
        if habits_possible_total > 0
        else 0
    )

    hydration_target_rate = (
        int(round((hydration_ok_days / max(1, water_logged_days)) * 100))
        if water_logged_days > 0
        else 0
    )
    avg_water_ml = int(round(water_sum / water_logged_days)) if water_logged_days > 0 else 0

    consistency = AnalyticsConsistencyMetrics(
        habit_completion_rate=habit_completion_rate,
        habits_completed_total=habits_completed_total,
        habits_possible_total=habits_possible_total,
        hydration_target_rate=hydration_target_rate,
        hydration_ok_days=hydration_ok_days,
        avg_water_ml=avg_water_ml,
        target_water_ml=target_water_ml,
    )

    return AnalyticsSummaryResponse(
        days_count=safe_days,
        start_date=start_day,
        end_date=resolved_end,
        total_study_minutes=total_study_minutes,
        avg_daily_study_minutes=avg_daily_study_minutes,
        study_series=study_series,
        by_course=by_course,
        workouts=workouts_metrics,
        correlation_series=correlation_series,
        avg_sleep_hours=round(sum(sleep_vals) / len(sleep_vals), 1) if sleep_vals else None,
        avg_energy_level=round(sum(energy_vals) / len(energy_vals), 1) if energy_vals else None,
        avg_mood_score=round(sum(mood_vals) / len(mood_vals), 1) if mood_vals else None,
        avg_stress_level=round(sum(stress_vals) / len(stress_vals), 1) if stress_vals else None,
        consistency=consistency,
    )
