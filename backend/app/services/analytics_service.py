"""Cross-module analytics aggregation service for 7 / 14 / 30 day horizons (Modül 18)."""

from __future__ import annotations

import calendar
from collections import Counter
from datetime import date, timedelta
from typing import Any, Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    Book,
    BudgetEntry,
    DailyBiometric,
    Habit,
    HabitLog,
    MoodEntry,
    StudySession,
    Task,
    VisionItem,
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
    MonthlyPostcardResponse,
    YearInPixelsResponse,
    YearPixelDay,
)
from app.services import settings_service
from app.services.wellness_service import WORKOUT_TYPE_LABELS

_TR_WEEKDAYS_SHORT = ("Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz")
_TR_MONTH_NAMES = (
    "Ocak",
    "Şubat",
    "Mart",
    "Nisan",
    "Mayıs",
    "Haziran",
    "Temmuz",
    "Ağustos",
    "Eylül",
    "Ekim",
    "Kasım",
    "Aralık",
)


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


def _task_effective_day(task: Task) -> Optional[date]:
    """Tamamlanan bir görevin analitik günü (completed_at > due_date > updated_at)."""
    if task.completed_at is not None:
        return task.completed_at.date()
    if task.due_date is not None:
        return task.due_date
    if task.updated_at is not None:
        return task.updated_at.date()
    return None


def _compute_composite_level(
    *,
    mood_score: Optional[int],
    habits_done: int,
    workout_done: bool,
    focus_minutes: int,
    tasks_done: int,
) -> int:
    """Günlük aktivite ve ruh hali yoğunluğuna göre 0..4 ısı seviyesi hesapla."""
    points = 0
    if mood_score is not None:
        points += 1
        if mood_score >= 4:
            points += 1
    if habits_done > 0:
        points += 1
        if habits_done >= 3:
            points += 1
    if workout_done:
        points += 2
    if focus_minutes > 0:
        points += 1
        if focus_minutes >= 60:
            points += 1
    if tasks_done > 0:
        points += 1
        if tasks_done >= 3:
            points += 1

    if points <= 0:
        return 0
    if points == 1:
        return 1
    if points <= 3:
        return 2
    if points <= 5:
        return 3
    return 4


def build_year_in_pixels(
    db: Session,
    year: Optional[int] = None,
) -> YearInPixelsResponse:
    """Seçili yılın tamamı (365/366 gün) için toplu sorgularla günlük piksel mozaiği üret."""
    resolved_year = year if year is not None else date.today().year
    start_day = date(resolved_year, 1, 1)
    end_day = date(resolved_year, 12, 31)
    days_in_year = (end_day - start_day).days + 1

    # 1. Ruh Hali (her günün en son kaydı)
    mood_rows = list(
        db.execute(
            select(MoodEntry)
            .where(MoodEntry.entry_date >= start_day)
            .where(MoodEntry.entry_date <= end_day)
            .order_by(MoodEntry.entry_date.desc(), MoodEntry.id.desc())
        ).scalars()
    )
    mood_by_day: dict[date, MoodEntry] = {}
    for m in mood_rows:
        if m.entry_date not in mood_by_day:
            mood_by_day[m.entry_date] = m

    # 2. Alışkanlıklar (tamamlanan check-in sayısı)
    habit_rows = list(
        db.execute(
            select(HabitLog.log_date)
            .where(HabitLog.log_date >= start_day)
            .where(HabitLog.log_date <= end_day)
            .where(HabitLog.is_completed.is_(True))
        ).scalars()
    )
    habits_by_day: dict[date, int] = {}
    for log_d in habit_rows:
        habits_by_day[log_d] = habits_by_day.get(log_d, 0) + 1

    # 3. Antrenmanlar (tamamlanan)
    workout_rows = list(
        db.execute(
            select(WorkoutLog.log_date)
            .where(WorkoutLog.log_date >= start_day)
            .where(WorkoutLog.log_date <= end_day)
            .where(WorkoutLog.is_completed.is_(True))
        ).scalars()
    )
    workout_days = set(workout_rows)
    total_workouts = len(workout_rows)

    # 4. Odak Oturumları
    study_rows = list(
        db.execute(
            select(StudySession.session_date, StudySession.duration_minutes)
            .where(StudySession.session_date >= start_day)
            .where(StudySession.session_date <= end_day)
        ).all()
    )
    focus_by_day: dict[date, int] = {}
    total_focus_minutes = 0
    for s_date, minutes in study_rows:
        mins = int(minutes or 0)
        focus_by_day[s_date] = focus_by_day.get(s_date, 0) + mins
        total_focus_minutes += mins

    # 5. Tamamlanan Görevler
    done_tasks = list(
        db.execute(select(Task).where(Task.status == "done")).scalars()
    )
    tasks_by_day: dict[date, int] = {}
    for t in done_tasks:
        eff = _task_effective_day(t)
        if eff is not None and start_day <= eff <= end_day:
            tasks_by_day[eff] = tasks_by_day.get(eff, 0) + 1

    days_list: list[YearPixelDay] = []
    active_days_count = 0
    longest_active_streak = 0
    current_streak = 0
    mood_scores: list[int] = []

    for offset in range(days_in_year):
        d = start_day + timedelta(days=offset)
        mood = mood_by_day.get(d)
        m_score = mood.mood_score if mood else None
        m_tag = mood.mood_tag if mood else None
        h_done = habits_by_day.get(d, 0)
        w_done = d in workout_days
        f_min = focus_by_day.get(d, 0)
        t_done = tasks_by_day.get(d, 0)

        if m_score is not None:
            mood_scores.append(m_score)

        level = _compute_composite_level(
            mood_score=m_score,
            habits_done=h_done,
            workout_done=w_done,
            focus_minutes=f_min,
            tasks_done=t_done,
        )

        if level > 0:
            active_days_count += 1
            current_streak += 1
            if current_streak > longest_active_streak:
                longest_active_streak = current_streak
        else:
            current_streak = 0

        days_list.append(
            YearPixelDay(
                date=d,
                month=d.month,
                day=d.day,
                mood_score=m_score,
                mood_tag=m_tag,
                habits_done=h_done,
                workout_done=w_done,
                focus_minutes=f_min,
                tasks_done=t_done,
                composite_level=level,
            )
        )

    avg_mood = (
        round(sum(mood_scores) / len(mood_scores), 1) if mood_scores else None
    )

    return YearInPixelsResponse(
        year=resolved_year,
        days_in_year=days_in_year,
        active_days_count=active_days_count,
        longest_active_streak=longest_active_streak,
        avg_mood_score=avg_mood,
        total_workouts=total_workouts,
        total_focus_minutes=total_focus_minutes,
        days=days_list,
    )


def _compose_editorial_note(
    *,
    month_label: str,
    total_focus_minutes: int,
    tasks_completed: int,
    habits_completed: int,
    workouts_completed: int,
    books_finished: int,
    vision_achieved: int,
    total_saved_amount: float,
    avg_mood_score: Optional[float],
    avg_sleep_hours: Optional[float],
) -> str:
    """Ayın verisine göre sıcak, zarif ve suçluluk yaratmayan tek cümlelik özet."""
    highlights: list[str] = []
    if total_focus_minutes > 0:
        if total_focus_minutes >= 60:
            hours = total_focus_minutes / 60
            highlights.append(f"{hours:.1f} saat derin odak")
        else:
            highlights.append(f"{total_focus_minutes} dk odak")
    if workouts_completed > 0:
        highlights.append(f"{workouts_completed} antrenman")
    if tasks_completed > 0:
        highlights.append(f"{tasks_completed} tamamlanan görev")
    if habits_completed > 0:
        highlights.append(f"{habits_completed} alışkanlık adımı")
    if books_finished > 0:
        highlights.append(f"{books_finished} bitirilen kitap")
    if vision_achieved > 0:
        highlights.append(f"{vision_achieved} gerçekleşen hayal")
    if total_saved_amount > 0:
        formatted_save = f"{total_saved_amount:,.0f}".replace(",", ".")
        highlights.append(f"₺{formatted_save} birikim")

    if not highlights and avg_mood_score is None and avg_sleep_hours is None:
        return "Bu ayın sayfaları henüz taze; ilk küçük adımlarınla dolmaya hazır ✦"

    if not highlights:
        return (
            f"{month_label} boyunca kendine dönüp dinlenme ve farkındalık alanları açtın ✦"
        )

    top_parts = highlights[:3]
    if len(top_parts) == 1:
        summary_str = top_parts[0]
    elif len(top_parts) == 2:
        summary_str = f"{top_parts[0]} ve {top_parts[1]}"
    else:
        summary_str = f"{top_parts[0]}, {top_parts[1]} ve {top_parts[2]}"

    return f"{month_label} ayında {summary_str} ile kendi sakin ritmini özenle dokudun ✦"


def build_monthly_postcard(
    db: Session,
    year: Optional[int] = None,
    month: Optional[int] = None,
) -> MonthlyPostcardResponse:
    """Seçili ayın tüm modüllerden süzülen Aylık Özet Kartpostalı (Monthly Wrapped)."""
    today = date.today()
    resolved_year = year if year is not None else today.year
    resolved_month = month if month is not None else today.month
    if resolved_month < 1 or resolved_month > 12:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ay değeri 1 ile 12 arasında olmalıdır.",
        )

    last_day = calendar.monthrange(resolved_year, resolved_month)[1]
    start_day = date(resolved_year, resolved_month, 1)
    end_day = date(resolved_year, resolved_month, last_day)
    month_label = f"{_TR_MONTH_NAMES[resolved_month - 1]} {resolved_year}"

    # 1. Odak
    study_mins = list(
        db.execute(
            select(StudySession.duration_minutes)
            .where(StudySession.session_date >= start_day)
            .where(StudySession.session_date <= end_day)
        ).scalars()
    )
    total_focus_minutes = sum(int(m or 0) for m in study_mins)

    # 2. Görevler
    done_tasks = list(db.execute(select(Task).where(Task.status == "done")).scalars())
    tasks_completed = sum(
        1
        for t in done_tasks
        if (eff := _task_effective_day(t)) is not None and start_day <= eff <= end_day
    )

    # 3. Alışkanlıklar
    habits_completed = len(
        list(
            db.execute(
                select(HabitLog.id)
                .where(HabitLog.log_date >= start_day)
                .where(HabitLog.log_date <= end_day)
                .where(HabitLog.is_completed.is_(True))
            ).scalars()
        )
    )

    # 4. Antrenmanlar
    workouts_completed = len(
        list(
            db.execute(
                select(WorkoutLog.id)
                .where(WorkoutLog.log_date >= start_day)
                .where(WorkoutLog.log_date <= end_day)
                .where(WorkoutLog.is_completed.is_(True))
            ).scalars()
        )
    )

    # 5. Uyku Ortalaması
    sleep_vals = [
        float(h)
        for h in db.execute(
            select(DailyBiometric.sleep_hours)
            .where(DailyBiometric.log_date >= start_day)
            .where(DailyBiometric.log_date <= end_day)
            .where(DailyBiometric.sleep_hours.is_not(None))
        ).scalars()
        if h is not None
    ]
    avg_sleep_hours = (
        round(sum(sleep_vals) / len(sleep_vals), 1) if sleep_vals else None
    )

    # 6. Ruh Hali & Baskın Etiket & İyi Gelen Not
    mood_rows = list(
        db.execute(
            select(MoodEntry)
            .where(MoodEntry.entry_date >= start_day)
            .where(MoodEntry.entry_date <= end_day)
            .order_by(MoodEntry.entry_date.desc(), MoodEntry.id.desc())
        ).scalars()
    )
    avg_mood_score = (
        round(sum(m.mood_score for m in mood_rows) / len(mood_rows), 1)
        if mood_rows
        else None
    )
    mood_tags = [m.mood_tag.strip() for m in mood_rows if m.mood_tag and m.mood_tag.strip()]
    dominant_mood_tag = Counter(mood_tags).most_common(1)[0][0] if mood_tags else None
    latest_good_note = next(
        (
            m.good_thing_note.strip()
            for m in mood_rows
            if m.good_thing_note and m.good_thing_note.strip()
        ),
        None,
    )

    # 7. Kitaplık (bitirilen kitaplar, okunan sayfa ve favori alıntı)
    all_books = list(
        db.execute(select(Book).order_by(Book.updated_at.desc(), Book.id.desc())).scalars()
    )
    books_finished = 0
    pages_read = 0
    book_quote: Optional[str] = None

    for b in all_books:
        upd_day = b.updated_at.date() if b.updated_at else None
        finished_in_month = (
            b.status == "finished"
            and (
                (b.finished_at is not None and start_day <= b.finished_at <= end_day)
                or (b.finished_at is None and upd_day is not None and start_day <= upd_day <= end_day)
            )
        )
        touched_in_month = (
            finished_in_month
            or (b.started_at is not None and start_day <= b.started_at <= end_day)
            or (upd_day is not None and start_day <= upd_day <= end_day)
        )
        if finished_in_month:
            books_finished += 1
        if touched_in_month and b.current_page > 0:
            pages_read += int(b.current_page)
        if book_quote is None and touched_in_month and b.favorite_quote and b.favorite_quote.strip():
            book_quote = f"“{b.favorite_quote.strip()}” — {b.title}"

    # 8. Vizyon Panosu (bu ay gerçekleşen hayaller)
    achieved_visions = list(
        db.execute(
            select(VisionItem).where(VisionItem.is_achieved.is_(True))
        ).scalars()
    )
    vision_achieved = sum(
        1
        for v in achieved_visions
        if v.updated_at is not None and start_day <= v.updated_at.date() <= end_day
    )

    # 9. Bütçe Birikimi (saving toplamı)
    saving_amounts = list(
        db.execute(
            select(BudgetEntry.amount)
            .where(BudgetEntry.entry_type == "saving")
            .where(BudgetEntry.entry_date >= start_day)
            .where(BudgetEntry.entry_date <= end_day)
        ).scalars()
    )
    total_saved_amount = round(sum(float(a or 0.0) for a in saving_amounts), 2)

    highlight_quote = book_quote or latest_good_note
    editorial_note = _compose_editorial_note(
        month_label=month_label,
        total_focus_minutes=total_focus_minutes,
        tasks_completed=tasks_completed,
        habits_completed=habits_completed,
        workouts_completed=workouts_completed,
        books_finished=books_finished,
        vision_achieved=vision_achieved,
        total_saved_amount=total_saved_amount,
        avg_mood_score=avg_mood_score,
        avg_sleep_hours=avg_sleep_hours,
    )

    return MonthlyPostcardResponse(
        year=resolved_year,
        month=resolved_month,
        month_label=month_label,
        total_focus_minutes=total_focus_minutes,
        tasks_completed=tasks_completed,
        habits_completed=habits_completed,
        workouts_completed=workouts_completed,
        avg_sleep_hours=avg_sleep_hours,
        avg_mood_score=avg_mood_score,
        dominant_mood_tag=dominant_mood_tag,
        books_finished=books_finished,
        pages_read=pages_read,
        vision_achieved=vision_achieved,
        total_saved_amount=total_saved_amount,
        highlight_quote=highlight_quote,
        editorial_note=editorial_note,
    )
