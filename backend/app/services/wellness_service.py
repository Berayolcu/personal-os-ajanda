"""Business logic service for Physical Wellness: Workouts (M10-11), Nutrition (M12), Biometrics (M13)."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import DailyBiometric, NutritionLog, Phase, WorkoutLog
from app.schemas import (
    BiometricTrendPoint,
    BiometricTrendResponse,
    DailyBiometricRead,
    DailyBiometricUpsert,
    NutritionDayResponse,
    NutritionLogCreate,
    NutritionLogRead,
    NutritionSummaryResponse,
    NutritionWeeklyDay,
    WaterAddRequest,
    WaterAddResponse,
    WorkoutDaySlot,
    WorkoutGenerateResponse,
    WorkoutLogCreate,
    WorkoutLogRead,
    WorkoutLogUpdate,
    WorkoutStatsResponse,
    WorkoutTypeBreakdown,
    WorkoutWeekResponse,
)

_TR_WEEKDAYS_SHORT = ("Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz")
_TR_WEEKDAYS_FULL = (
    "Pazartesi",
    "Salı",
    "Çarşamba",
    "Perşembe",
    "Cuma",
    "Cumartesi",
    "Pazar",
)

WORKOUT_TYPE_LABELS: dict[str, str] = {
    "full_body": "Full Body (Tüm Vücut)",
    "strength": "Kuvvet",
    "metcon": "Kondisyon / MetCon",
    "punching_bag": "Kum Torbası & Boks",
    "cardio": "Kardiyo",
    "walk": "Yürüyüş",
    "mobility": "Mobilite",
    "flexibility": "Esneklik / Esneme",
    "hiit": "HIIT",
    "rest": "Aktif Dinlenme",
}

MEAL_DEFAULT_TITLES: dict[str, str] = {
    "breakfast": "Kahvaltı",
    "lunch": "Öğle Öğünü",
    "dinner": "Akşam Öğünü",
    "snack": "Ara Öğün",
    "supplement": "Takviye",
}

DEFAULT_FULL_BODY_TEMPLATES: tuple[dict[str, object], ...] = (
    {
        "weekday": 2,  # Çarşamba
        "plan_day": "wed",
        "template_key": "full_body_a",
        "title": "Full Body A (Kuvvet Odaklı)",
        "workout_type": "full_body",
        "duration_minutes": 55,
        "intensity": "high",
        "notes": (
            "Isınma 8 dk mobilite • Squat 4x8 • Dumbbell Bench Press / Şınav 4x10 • "
            "Barbell/Dumbbell Row 4x10 • Overhead Press 3x10 • Plank 3x60sn"
        ),
    },
    {
        "weekday": 4,  # Cuma
        "plan_day": "fri",
        "template_key": "full_body_b",
        "title": "Full Body B (Kondisyon / MetCon + Kum Torbası)",
        "workout_type": "punching_bag",
        "duration_minutes": 50,
        "intensity": "high",
        "notes": (
            "Kum Torbası 4x3 dk kombinasyon (1 dk dinlenme) • MetCon 4 tur: "
            "Kettlebell Swing 15 + Squat Jump 12 + Şınav 12 + İp Atlama 60sn • Soğuma 8 dk"
        ),
    },
    {
        "weekday": 6,  # Pazar
        "plan_day": "sun",
        "template_key": "full_body_c",
        "title": "Full Body C (Denge & Ağırlık)",
        "workout_type": "full_body",
        "duration_minutes": 50,
        "intensity": "moderate",
        "notes": (
            "Romanian Deadlift 4x10 • Bulgarian Split Squat 3x10/bacak • "
            "Pull-up / Lat Pulldown 4x8 • Face Pull 3x15 • Dead Bug & Kalça Mobilitesi 10 dk"
        ),
    },
)


def _monday_of_week(anchor: date) -> date:
    return anchor - timedelta(days=anchor.weekday())


def _get_active_phase_targets(db: Session) -> tuple[int, float]:
    from app.services.settings_service import get_preferences

    prefs = get_preferences(db)
    active_phase = db.execute(
        select(Phase).where(Phase.is_active.is_(True)).limit(1)
    ).scalar_one_or_none()
    target_water = prefs.daily_water_target_ml or (
        active_phase.target_water_ml if active_phase else 2500
    )
    target_sleep = active_phase.target_sleep_hours if active_phase else 7.5
    return target_water, target_sleep


def compute_sleep_hours_from_times(
    sleep_time: Optional[str], wake_time: Optional[str]
) -> Optional[float]:
    """Compute sleep duration in hours from HH:MM strings, handling midnight crossover."""
    if not sleep_time or not wake_time:
        return None
    try:
        sh, sm = map(int, sleep_time.strip().split(":")[:2])
        wh, wm = map(int, wake_time.strip().split(":")[:2])
    except ValueError:
        return None
    if not (0 <= sh <= 23 and 0 <= sm <= 59 and 0 <= wh <= 23 and 0 <= wm <= 59):
        return None
    start_mins = sh * 60 + sm
    end_mins = wh * 60 + wm
    diff = end_mins - start_mins
    if diff <= 0:
        diff += 24 * 60
    return round(diff / 60.0, 1)


def _get_workout_or_404(db: Session, workout_id: int) -> WorkoutLog:
    workout = db.get(WorkoutLog, workout_id)
    if workout is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Antrenman kaydı bulunamadı.",
        )
    return workout


# ---------------------------------------------------------------------------
# Modül 10 & 11: Weekly Workouts & Performance Logbook
# ---------------------------------------------------------------------------
def get_weekly_workouts(db: Session, anchor_date: date) -> WorkoutWeekResponse:
    monday = _monday_of_week(anchor_date)
    sunday = monday + timedelta(days=6)
    today = date.today()

    rows = list(
        db.execute(
            select(WorkoutLog)
            .where(WorkoutLog.log_date >= monday)
            .where(WorkoutLog.log_date <= sunday)
            .order_by(WorkoutLog.log_date.asc(), WorkoutLog.id.asc())
        ).scalars()
    )

    by_day: dict[date, list[WorkoutLogRead]] = {
        monday + timedelta(days=i): [] for i in range(7)
    }
    for row in rows:
        serialized = WorkoutLogRead.model_validate(row)
        if row.log_date in by_day:
            by_day[row.log_date].append(serialized)

    days: list[WorkoutDaySlot] = []
    for offset in range(7):
        day = monday + timedelta(days=offset)
        days.append(
            WorkoutDaySlot(
                date=day,
                day_short=_TR_WEEKDAYS_SHORT[day.weekday()],
                day_name=_TR_WEEKDAYS_FULL[day.weekday()],
                day_number=day.day,
                is_today=(day == today),
                is_default_training_day=(day.weekday() in (2, 4, 6)),
                workouts=by_day[day],
            )
        )

    planned_count = len(rows)
    completed_count = sum(1 for r in rows if r.is_completed)
    total_minutes = sum(r.duration_minutes for r in rows if r.is_completed)

    return WorkoutWeekResponse(
        start_date=monday,
        end_date=sunday,
        planned_count=planned_count,
        completed_count=completed_count,
        total_minutes=total_minutes,
        days=days,
    )


def generate_default_weekly_workouts(
    db: Session, anchor_date: date
) -> WorkoutGenerateResponse:
    """Idempotently schedule default Wed / Fri / Sun Full Body workouts for the target week."""
    monday = _monday_of_week(anchor_date)
    sunday = monday + timedelta(days=6)

    existing_week = list(
        db.execute(
            select(WorkoutLog)
            .where(WorkoutLog.log_date >= monday)
            .where(WorkoutLog.log_date <= sunday)
        ).scalars()
    )
    existing_keys = {w.template_key for w in existing_week if w.template_key}
    existing_dates = {w.log_date for w in existing_week}

    created: list[WorkoutLog] = []
    skipped = 0

    for tpl in DEFAULT_FULL_BODY_TEMPLATES:
        target_day = monday + timedelta(days=int(tpl["weekday"]))  # type: ignore[arg-type]
        template_key = str(tpl["template_key"])

        if template_key in existing_keys or target_day in existing_dates:
            skipped += 1
            continue

        workout = WorkoutLog(
            log_date=target_day,
            scheduled_date=target_day,
            plan_day=str(tpl["plan_day"]),
            template_key=template_key,
            is_completed=False,
            title=str(tpl["title"]),
            workout_type=str(tpl["workout_type"]),
            duration_minutes=int(tpl["duration_minutes"]),  # type: ignore[arg-type]
            intensity=str(tpl["intensity"]),
            notes=str(tpl["notes"]),
        )
        db.add(workout)
        created.append(workout)

    db.commit()
    for w in created:
        db.refresh(w)

    if created:
        message = f"Bu hafta için {len(created)} Full Body antrenmanı planlandı (Çar / Cum / Paz)."
    else:
        message = "Bu hafta için varsayılan antrenman günleri zaten planlı — mevcut kayıtlar korundu."

    return WorkoutGenerateResponse(
        start_date=monday,
        end_date=sunday,
        created_count=len(created),
        skipped_count=skipped,
        workouts=[WorkoutLogRead.model_validate(w) for w in created],
        message=message,
    )


def create_workout(db: Session, payload: WorkoutLogCreate) -> WorkoutLogRead:
    resolved_date = payload.scheduled_date or payload.log_date or date.today()
    workout = WorkoutLog(
        log_date=resolved_date,
        scheduled_date=resolved_date,
        plan_day=payload.plan_day,
        template_key=payload.template_key,
        is_completed=payload.is_completed,
        title=payload.title.strip(),
        workout_type=payload.workout_type,
        duration_minutes=payload.duration_minutes,
        intensity=payload.intensity,
        calories_burned=payload.calories_burned,
        perceived_exertion=payload.perceived_exertion,
        exercises_json=payload.exercises_json,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(workout)
    db.commit()
    db.refresh(workout)
    return WorkoutLogRead.model_validate(workout)


def update_workout(
    db: Session, workout_id: int, payload: WorkoutLogUpdate
) -> WorkoutLogRead:
    workout = _get_workout_or_404(db, workout_id)
    updates = payload.model_dump(exclude_unset=True)

    # Keep log_date and scheduled_date synchronized when shifting a workout to another day
    new_date = updates.get("scheduled_date") or updates.get("log_date")
    if new_date is not None:
        workout.log_date = new_date
        workout.scheduled_date = new_date
        updates.pop("log_date", None)
        updates.pop("scheduled_date", None)

    for field, value in updates.items():
        if field == "title" and isinstance(value, str):
            value = value.strip()
        elif field == "notes" and isinstance(value, str):
            value = value.strip() or None
        setattr(workout, field, value)

    db.commit()
    db.refresh(workout)
    return WorkoutLogRead.model_validate(workout)


def toggle_workout(db: Session, workout_id: int) -> WorkoutLogRead:
    workout = _get_workout_or_404(db, workout_id)
    workout.is_completed = not workout.is_completed
    db.commit()
    db.refresh(workout)
    return WorkoutLogRead.model_validate(workout)


def delete_workout(db: Session, workout_id: int) -> None:
    workout = _get_workout_or_404(db, workout_id)
    db.delete(workout)
    db.commit()


def get_workout_stats(db: Session, days: int = 30) -> WorkoutStatsResponse:
    today = date.today()
    start_day = today - timedelta(days=days - 1)

    rows = list(
        db.execute(
            select(WorkoutLog)
            .where(WorkoutLog.log_date >= start_day)
            .where(WorkoutLog.log_date <= today + timedelta(days=7))
            .order_by(WorkoutLog.log_date.desc(), WorkoutLog.id.desc())
        ).scalars()
    )

    in_window = [r for r in rows if start_day <= r.log_date <= today]
    completed = [r for r in in_window if r.is_completed]
    total_minutes = sum(r.duration_minutes for r in completed)

    rpe_values = [r.perceived_exertion for r in completed if r.perceived_exertion is not None]
    avg_rpe = round(sum(rpe_values) / len(rpe_values), 1) if rpe_values else None

    type_map: dict[str, WorkoutTypeBreakdown] = {}
    for w in completed:
        if w.workout_type not in type_map:
            type_map[w.workout_type] = WorkoutTypeBreakdown(
                workout_type=w.workout_type,
                label=WORKOUT_TYPE_LABELS.get(w.workout_type, w.workout_type),
                count=0,
                total_minutes=0,
            )
        entry = type_map[w.workout_type]
        entry.count += 1
        entry.total_minutes += w.duration_minutes

    by_type = sorted(type_map.values(), key=lambda x: x.total_minutes, reverse=True)

    return WorkoutStatsResponse(
        period_days=days,
        completed_count=len(completed),
        planned_count=len(in_window),
        total_minutes=total_minutes,
        avg_rpe=avg_rpe,
        by_type=by_type,
        recent_logs=[WorkoutLogRead.model_validate(r) for r in rows[:25]],
    )


# ---------------------------------------------------------------------------
# Modül 12: Nutrition & Hydration
# ---------------------------------------------------------------------------
def add_water(db: Session, payload: WaterAddRequest) -> WaterAddResponse:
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


def get_nutrition_for_date(db: Session, target_date: date) -> NutritionDayResponse:
    target_water_ml, _ = _get_active_phase_targets(db)
    biometric = db.execute(
        select(DailyBiometric).where(DailyBiometric.log_date == target_date)
    ).scalar_one_or_none()
    water_ml = biometric.water_ml if biometric else 0
    hydration_percent = (
        min(100, int(round((water_ml / target_water_ml) * 100))) if target_water_ml > 0 else 0
    )

    meals = list(
        db.execute(
            select(NutritionLog)
            .where(NutritionLog.log_date == target_date)
            .order_by(NutritionLog.id.asc())
        ).scalars()
    )

    return NutritionDayResponse(
        target_date=target_date,
        water_ml=water_ml,
        target_water_ml=target_water_ml,
        hydration_percent=hydration_percent,
        protein_meals_count=sum(1 for m in meals if m.protein_focus),
        veggie_meals_count=sum(1 for m in meals if m.veggie_focus),
        meals=[NutritionLogRead.model_validate(m) for m in meals],
    )


def create_or_update_nutrition(
    db: Session, payload: NutritionLogCreate
) -> NutritionLogRead:
    resolved_date = payload.log_date or date.today()
    resolved_title = (
        payload.title.strip()
        if payload.title and payload.title.strip()
        else MEAL_DEFAULT_TITLES.get(payload.meal_type, "Öğün")
    )

    if payload.id is not None:
        existing = db.get(NutritionLog, payload.id)
        if existing is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Öğün kaydı bulunamadı.",
            )
        existing.log_date = resolved_date
        existing.meal_type = payload.meal_type
        existing.title = resolved_title
        existing.protein_focus = payload.protein_focus
        existing.veggie_focus = payload.veggie_focus
        existing.calories = payload.calories
        existing.protein_g = payload.protein_g
        existing.carbs_g = payload.carbs_g
        existing.fat_g = payload.fat_g
        existing.quality_score = payload.quality_score
        existing.notes = payload.notes.strip() if payload.notes else None
        db.commit()
        db.refresh(existing)
        return NutritionLogRead.model_validate(existing)

    entry = NutritionLog(
        log_date=resolved_date,
        meal_type=payload.meal_type,
        title=resolved_title,
        protein_focus=payload.protein_focus,
        veggie_focus=payload.veggie_focus,
        calories=payload.calories,
        protein_g=payload.protein_g,
        carbs_g=payload.carbs_g,
        fat_g=payload.fat_g,
        quality_score=payload.quality_score,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return NutritionLogRead.model_validate(entry)


def delete_nutrition(db: Session, nutrition_id: int) -> None:
    entry = db.get(NutritionLog, nutrition_id)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Öğün kaydı bulunamadı.",
        )
    db.delete(entry)
    db.commit()


def get_nutrition_summary(
    db: Session, end_date: date
) -> NutritionSummaryResponse:
    start_date = end_date - timedelta(days=6)
    today = date.today()
    target_water_ml, _ = _get_active_phase_targets(db)

    biometrics = {
        b.log_date: b
        for b in db.execute(
            select(DailyBiometric)
            .where(DailyBiometric.log_date >= start_date)
            .where(DailyBiometric.log_date <= end_date)
        ).scalars()
    }
    meals = list(
        db.execute(
            select(NutritionLog)
            .where(NutritionLog.log_date >= start_date)
            .where(NutritionLog.log_date <= end_date)
        ).scalars()
    )
    meals_by_day: dict[date, list[NutritionLog]] = {
        start_date + timedelta(days=i): [] for i in range(7)
    }
    for meal in meals:
        if meal.log_date in meals_by_day:
            meals_by_day[meal.log_date].append(meal)

    days: list[NutritionWeeklyDay] = []
    water_sum = 0
    hydration_ok_days = 0
    protein_focus_days = 0
    veggie_focus_days = 0

    for offset in range(7):
        day = start_date + timedelta(days=offset)
        bio = biometrics.get(day)
        day_meals = meals_by_day[day]
        water = bio.water_ml if bio else 0
        hydration_ok = water >= int(round(target_water_ml * 0.85))
        has_protein = any(m.protein_focus for m in day_meals)
        has_veggie = any(m.veggie_focus for m in day_meals)

        water_sum += water
        if hydration_ok:
            hydration_ok_days += 1
        if has_protein:
            protein_focus_days += 1
        if has_veggie:
            veggie_focus_days += 1

        days.append(
            NutritionWeeklyDay(
                date=day,
                day_short=_TR_WEEKDAYS_SHORT[day.weekday()],
                day_number=day.day,
                is_today=(day == today),
                water_ml=water,
                target_water_ml=target_water_ml,
                hydration_ok=hydration_ok,
                meals_count=len(day_meals),
                protein_focus=has_protein,
                veggie_focus=has_veggie,
            )
        )

    return NutritionSummaryResponse(
        start_date=start_date,
        end_date=end_date,
        target_water_ml=target_water_ml,
        avg_water_ml=int(round(water_sum / 7)),
        hydration_ok_days=hydration_ok_days,
        protein_focus_days=protein_focus_days,
        veggie_focus_days=veggie_focus_days,
        days=days,
    )


# ---------------------------------------------------------------------------
# Modül 13: Sleep & Energy Biometrics
# ---------------------------------------------------------------------------
def get_biometric_for_date(
    db: Session, target_date: date
) -> Optional[DailyBiometricRead]:
    row = db.execute(
        select(DailyBiometric).where(DailyBiometric.log_date == target_date)
    ).scalar_one_or_none()
    if row is None:
        return None
    if row.sleep_time is None and row.bed_time is not None:
        row.sleep_time = row.bed_time
    return DailyBiometricRead.model_validate(row)


def upsert_biometric_for_date(
    db: Session, target_date: date, payload: DailyBiometricUpsert
) -> DailyBiometricRead:
    row = db.execute(
        select(DailyBiometric).where(DailyBiometric.log_date == target_date)
    ).scalar_one_or_none()

    if row is None:
        row = DailyBiometric(log_date=target_date, water_ml=0)
        db.add(row)

    updates = payload.model_dump(exclude_unset=True)

    # Synchronize sleep_time and bed_time cleanly
    resolved_sleep_time = updates.get("sleep_time") or updates.get("bed_time")
    if "sleep_time" in updates or "bed_time" in updates:
        row.sleep_time = resolved_sleep_time
        row.bed_time = resolved_sleep_time
        updates.pop("sleep_time", None)
        updates.pop("bed_time", None)

    for field, value in updates.items():
        if field == "notes" and isinstance(value, str):
            value = value.strip() or None
        setattr(row, field, value)

    # Auto-calculate sleep_hours if sleep_time and wake_time are present and sleep_hours not manually forced
    if "sleep_hours" not in updates or updates.get("sleep_hours") is None:
        computed = compute_sleep_hours_from_times(row.sleep_time or row.bed_time, row.wake_time)
        if computed is not None:
            row.sleep_hours = computed

    db.commit()
    db.refresh(row)
    return DailyBiometricRead.model_validate(row)


def get_biometric_trend(
    db: Session, days: int = 14, end_date: Optional[date] = None
) -> BiometricTrendResponse:
    safe_days = max(3, min(90, days))
    resolved_end = end_date or date.today()
    start_day = resolved_end - timedelta(days=safe_days - 1)
    _, target_sleep_hours = _get_active_phase_targets(db)

    rows = {
        b.log_date: b
        for b in db.execute(
            select(DailyBiometric)
            .where(DailyBiometric.log_date >= start_day)
            .where(DailyBiometric.log_date <= resolved_end)
        ).scalars()
    }

    points: list[BiometricTrendPoint] = []
    sleep_vals: list[float] = []
    qual_vals: list[int] = []
    energy_vals: list[int] = []

    for offset in range(safe_days):
        day = start_day + timedelta(days=offset)
        bio = rows.get(day)
        if bio:
            if bio.sleep_hours is not None:
                sleep_vals.append(bio.sleep_hours)
            if bio.sleep_quality is not None:
                qual_vals.append(bio.sleep_quality)
            if bio.energy_level is not None:
                energy_vals.append(bio.energy_level)
        points.append(
            BiometricTrendPoint(
                date=day,
                day_short=_TR_WEEKDAYS_SHORT[day.weekday()],
                day_number=day.day,
                sleep_hours=bio.sleep_hours if bio else None,
                sleep_quality=bio.sleep_quality if bio else None,
                energy_level=bio.energy_level if bio else None,
                water_ml=bio.water_ml if bio else 0,
            )
        )

    return BiometricTrendResponse(
        days_count=safe_days,
        start_date=start_day,
        end_date=resolved_end,
        target_sleep_hours=target_sleep_hours,
        avg_sleep_hours=round(sum(sleep_vals) / len(sleep_vals), 1) if sleep_vals else None,
        avg_sleep_quality=round(sum(qual_vals) / len(qual_vals), 1) if qual_vals else None,
        avg_energy_level=round(sum(energy_vals) / len(energy_vals), 1) if energy_vals else None,
        points=points,
    )
