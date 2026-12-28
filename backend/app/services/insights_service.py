"""Rule-based Smart Notifications & Flex Mode recommendation engine (Modül 19)."""

from __future__ import annotations

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import DailyBiometric, Exam, MoodEntry, Task, WorkoutLog
from app.schemas import InsightRecommendation, InsightsResponse
from app.services import settings_service

_WEEKDAY_KEYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


def evaluate_recommendations(
    db: Session, target_date: date
) -> InsightsResponse:
    """Inspect sleep, energy, stress, open tasks, exams, and workout day to generate gentle insights."""
    prefs = settings_service.get_preferences(db)

    biometric = db.execute(
        select(DailyBiometric).where(DailyBiometric.log_date == target_date)
    ).scalar_one_or_none()

    mood = db.execute(
        select(MoodEntry)
        .where(MoodEntry.entry_date == target_date)
        .order_by(MoodEntry.recorded_at.desc(), MoodEntry.id.desc())
        .limit(1)
    ).scalar_one_or_none()

    open_tasks = list(
        db.execute(
            select(Task)
            .where((Task.due_date == target_date) | (Task.due_date.is_(None)))
            .where(Task.status.in_(["todo", "in_progress"]))
        ).scalars()
    )

    today_workouts = list(
        db.execute(
            select(WorkoutLog).where(WorkoutLog.log_date == target_date)
        ).scalars()
    )

    upcoming_exam = db.execute(
        select(Exam)
        .options(selectinload(Exam.course))
        .where(Exam.status == "upcoming")
        .order_by(Exam.exam_date.asc())
        .limit(1)
    ).scalar_one_or_none()

    recommendations: list[InsightRecommendation] = []
    suggest_flex_mode = False
    flex_reason: str | None = None

    sleep_hours = biometric.sleep_hours if biometric else None
    energy_level = (
        biometric.energy_level
        if (biometric and biometric.energy_level is not None)
        else (mood.energy_score if mood else None)
    )
    stress_level = mood.stress_score if mood else None
    water_ml = biometric.water_ml if biometric else 0

    # Kural 1: Düşük Enerji veya Yetersiz Uyku -> Esneme Modu Önerisi
    low_energy = energy_level is not None and energy_level <= prefs.flex_energy_threshold
    low_sleep = sleep_hours is not None and sleep_hours < prefs.flex_sleep_threshold
    if low_energy or low_sleep:
        suggest_flex_mode = True
        flex_reason = (
            f"Uyku ({sleep_hours} s) veya enerji ({energy_level}/5) bugün düşük eşikte."
            if sleep_hours is not None and energy_level is not None
            else "Bugün toparlanma ve hafif tempo günü öneriliyor."
        )
        recommendations.append(
            InsightRecommendation(
                id="low-energy-flex",
                severity="attention",
                action_type="flex_mode",
                title="Esneme Modu Önerisi",
                message=(
                    "Bugün enerjin düşük görünüyor. Büt bloklarını 25/5'e çekip "
                    "Full Body yerine hafif yürüyüş veya mobilite seçebilirsin."
                ),
                action_label="25/5 Odak Sayacına Geç",
                target_route="/focus",
            )
        )

    # Kural 2: Yüksek Stres -> Akşam Beyin Boşaltma
    if stress_level is not None and stress_level >= prefs.flex_stress_threshold:
        suggest_flex_mode = True
        if flex_reason is None:
            flex_reason = f"Stres puanın ({stress_level}/5) yüksek görünüyor."
        recommendations.append(
            InsightRecommendation(
                id="high-stress-brain-dump",
                severity="attention",
                action_type="brain_dump",
                title="Zihni Hafifletme Zamanı",
                message=(
                    "Stres seviyen yüksek; akşam bloğuna kısa bir Beyin Boşaltma "
                    "(Brain Dump) eklemek zihnindeki gürültüyü azaltmaya iyi gelebilir."
                ),
                action_label="Beyin Boşaltmayı Aç",
                target_route="/journal",
            )
        )

    # Kural 3: Spor Günü (varsayılan Çar/Cum/Paz) ve Antrenman Tamamlanmadıysa
    weekday_key = _WEEKDAY_KEYS[target_date.weekday()]
    is_training_day = weekday_key in set(prefs.workout_days)
    has_completed_workout = any(w.is_completed for w in today_workouts)
    if is_training_day and not has_completed_workout:
        recommendations.append(
            InsightRecommendation(
                id="training-day-reminder",
                severity="gentle",
                action_type="workout",
                title="Bugün Spor Günü (Full Body)",
                message=(
                    "Bugün spor günü (Full Body). Hazır olduğunda başlatabilir veya "
                    "yorgunsan tek tıkla yarına kaydırabilirsin."
                ),
                action_label="Spor Planını Aç",
                target_route="/workouts",
            )
        )

    # Kural 4: Çok Fazla Açık Görev -> Öncelik Sadeleştirme
    if len(open_tasks) >= 6:
        recommendations.append(
            InsightRecommendation(
                id="many-open-tasks",
                severity="gentle",
                action_type="flex_mode",
                title="Görev Yükünü Sadeleştir",
                message=(
                    f"Bugün {len(open_tasks)} açık görevin var. En kritik 2–3 adımı seçip "
                    "diğerlerini 'Herhangi Bir Zaman' bloğuna bırakabilirsin."
                ),
                action_label="Ajandayı Düzenle",
                target_route="/agenda",
            )
        )

    # Kural 5: Hidrasyon Hedefinin Yarısının Altındaysa
    if water_ml < int(prefs.daily_water_target_ml * 0.5):
        recommendations.append(
            InsightRecommendation(
                id="hydration-nudge",
                severity="info",
                action_type="hydration",
                title="Hidrasyon Hatırlatması",
                message=(
                    f"Bugün şu ana kadar {water_ml} ml su kaydedildi "
                    f"(Hedef: {prefs.daily_water_target_ml} ml). Bir bardak su zihin berraklığını destekler."
                ),
                action_label="Beslenme & Su",
                target_route="/nutrition",
            )
        )

    # Kural 6: Yaklaşan Büt Sınavı (<= 7 gün)
    if upcoming_exam is not None:
        days_left = (upcoming_exam.exam_date.date() - target_date).days
        if 0 <= days_left <= 7:
            course_code = upcoming_exam.course.code if upcoming_exam.course else "BÜT"
            recommendations.append(
                InsightRecommendation(
                    id="exam-soon-focus",
                    severity="gentle",
                    action_type="academic",
                    title=f"{course_code} Sınavına {days_left} Gün Kaldı",
                    message=(
                        f"{upcoming_exam.title} yaklaşıyor. Çıkmış soruları işaretlenmemiş "
                        "konulara odaklanmak en yüksek getiriyi sağlar."
                    ),
                    action_label="Büt Konularını Gör",
                    target_route="/academic",
                )
            )

    # Fallback: Her şey dengedeyse sakin pozitif onay
    if not recommendations:
        recommendations.append(
            InsightRecommendation(
                id="calm-balance",
                severity="info",
                action_type="celebrate",
                title="Ritmin Dengede Görünüyor",
                message=(
                    "Bugünkü uyku, enerji ve stres dengen iyi görünüyor. "
                    f"Sakin bir {prefs.default_pomodoro_preset} derin odak bloğu için harika bir zemin."
                ),
                action_label="Odak Başlat",
                target_route="/focus",
            )
        )

    summary_tone = (
        "gentle_flex"
        if suggest_flex_mode
        else ("energized" if (energy_level is not None and energy_level >= 4) else "calm")
    )

    return InsightsResponse(
        target_date=target_date,
        suggest_flex_mode=suggest_flex_mode,
        flex_reason=flex_reason,
        summary_tone=summary_tone,
        recommendations=recommendations,
    )
