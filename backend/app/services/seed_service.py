"""Database initialization helpers and idempotent default seed data service."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import Base, init_db
from app.models import (
    Course,
    DailyBiometric,
    Exam,
    ExamTopic,
    Habit,
    HabitLog,
    JournalEntry,
    MoodEntry,
    NutritionLog,
    Phase,
    PhaseMilestone,
    StudySession,
    Task,
    WorkoutLog,
)


def get_table_counts(db: Session) -> dict[str, int]:
    """Return row counts for every registered Personal OS table."""
    counts: dict[str, int] = {}
    for table_name, table in sorted(Base.metadata.tables.items()):
        count = db.execute(select(func.count()).select_from(table)).scalar_one()
        counts[table_name] = int(count)
    return counts


def seed_default_data(db: Session, force: bool = False) -> tuple[bool, dict[str, int]]:
    """Populate realistic Turkish Personal OS starter records idempotently."""
    init_db()

    existing_phases = db.execute(select(func.count(Phase.id))).scalar_one()
    if existing_phases > 0 and not force:
        return False, {}

    if force:
        for model in (
            HabitLog,
            StudySession,
            ExamTopic,
            Exam,
            Task,
            Habit,
            Course,
            PhaseMilestone,
            Phase,
            WorkoutLog,
            NutritionLog,
            DailyBiometric,
            MoodEntry,
            JournalEntry,
        ):
            db.query(model).delete()
        db.commit()

    today = date.today()
    now_utc = datetime.now(timezone.utc)

    # 1. 3 Ana Dönem (Modül 5)
    phase_rest = Phase(
        slug="dinlenme-ve-sistem-kurma",
        code="RESET",
        name="Dinlenme & Sistem Kurma",
        description="Uyku ritmini toparlama, zihinsel dağınıklığı temizleme ve sürdürülebilir günlük sistem kurma dönemi.",
        color_token="sage",
        icon="compass",
        start_date=today - timedelta(days=3),
        end_date=today + timedelta(days=10),
        is_active=True,
        sort_order=1,
        target_focus_hours_daily=3.5,
        target_sleep_hours=8.0,
        target_water_ml=2500,
        target_calories=2150,
    )
    phase_camp = Phase(
        slug="but-odakli-kamp",
        code="BUT_KAMP",
        name="Büt Odaklı Kamp",
        description="Yüksek derin odak blokları, konu kapatma ve geçmiş bütünleme soruları çözümü odaklı sınav sprinti.",
        color_token="indigo",
        icon="book",
        start_date=today + timedelta(days=11),
        end_date=today + timedelta(days=27),
        is_active=False,
        sort_order=2,
        target_focus_hours_daily=6.0,
        target_sleep_hours=7.5,
        target_water_ml=2750,
        target_calories=2250,
    )
    phase_social = Phase(
        slug="buyuk-reset-ve-sosyal-sarj",
        code="SOSYAL",
        name="Büyük Reset & Sosyal Şarj",
        description="Sınav sonrası derin dinlenme, spor sürekliliği, sosyal bağları tazeleme ve yeni dönem vizyonu.",
        color_token="terracotta",
        icon="sun",
        start_date=today + timedelta(days=28),
        end_date=today + timedelta(days=49),
        is_active=False,
        sort_order=3,
        target_focus_hours_daily=2.0,
        target_sleep_hours=8.0,
        target_water_ml=2500,
        target_calories=2300,
    )
    db.add_all([phase_rest, phase_camp, phase_social])
    db.flush()

    milestones = [
        PhaseMilestone(
            phase_id=phase_rest.id,
            title="7 gün üst üste 23:30 öncesi ekransız uykuya geçiş",
            due_date=today + timedelta(days=4),
            is_completed=False,
            notes="Telefon salon masasında şarja bırakılacak.",
        ),
        PhaseMilestone(
            phase_id=phase_rest.id,
            title="Tüm büt derslerinin eksik konu haritasını çıkar",
            due_date=today + timedelta(days=1),
            is_completed=True,
            completed_at=now_utc - timedelta(hours=5),
        ),
        PhaseMilestone(
            phase_id=phase_rest.id,
            title="Haftalık temel öğün ve su takip ritmini oturt",
            due_date=today + timedelta(days=6),
            is_completed=False,
        ),
        PhaseMilestone(
            phase_id=phase_camp.id,
            title="MAT201 + BLM204 son 3 yıl çıkmış sorularını bitir",
            due_date=today + timedelta(days=22),
            is_completed=False,
        ),
        PhaseMilestone(
            phase_id=phase_camp.id,
            title="Her ders için sınav öncesi T-2 gün tam deneme çöz",
            due_date=today + timedelta(days=25),
            is_completed=False,
        ),
        PhaseMilestone(
            phase_id=phase_social.id,
            title="Doğada tam gün telefonsuz yürüyüş & arkadaş buluşması",
            due_date=today + timedelta(days=34),
            is_completed=False,
        ),
    ]
    db.add_all(milestones)

    # 2. Courses, Exams & Topics (Modül 7)
    course_mat = Course(
        phase_id=phase_camp.id,
        code="MAT201",
        name="Diferansiyel Denklemler",
        term="Bütünleme Dönemi",
        is_resit=True,
        credits=4.0,
        target_grade="BB",
        current_progress=54,
        instructor="Dr. Öğr. Üyesi A. Kaya",
        color_token="indigo",
        notes="Laplace dönüşümleri ve 2. mertebe lineer denklemler öncelikli.",
    )
    course_blm = Course(
        phase_id=phase_camp.id,
        code="BLM204",
        name="Veri Yapıları ve Algoritmalar",
        term="Bütünleme Dönemi",
        is_resit=True,
        credits=4.0,
        target_grade="BA",
        current_progress=72,
        instructor="Doç. Dr. E. Demir",
        color_token="sage",
        notes="Graf algoritmaları (Dijkstra, MST) ve dengeli ağaçlar tekrar edilecek.",
    )
    course_fiz = Course(
        phase_id=phase_camp.id,
        code="FIZ102",
        name="Elektrik ve Manyetizma",
        term="Bütünleme Dönemi",
        is_resit=True,
        credits=3.0,
        target_grade="CB",
        current_progress=35,
        instructor="Prof. Dr. M. Arslan",
        color_token="terracotta",
        notes="Gauss yasası ve RC devre problemleri odak noktası.",
    )
    db.add_all([course_mat, course_blm, course_fiz])
    db.flush()

    exams = [
        Exam(
            course_id=course_mat.id,
            title="MAT201 Bütünleme Sınavı",
            exam_type="resit",
            exam_date=datetime.combine(
                today + timedelta(days=14), datetime.min.time(), tzinfo=timezone.utc
            ).replace(hour=10, minute=0),
            location="Mühendislik B-204",
            weight_percent=60.0,
            status="upcoming",
        ),
        Exam(
            course_id=course_blm.id,
            title="BLM204 Bütünleme Sınavı",
            exam_type="resit",
            exam_date=datetime.combine(
                today + timedelta(days=17), datetime.min.time(), tzinfo=timezone.utc
            ).replace(hour=13, minute=30),
            location="Bilgisayar Lab Amfi-1",
            weight_percent=60.0,
            status="upcoming",
        ),
        Exam(
            course_id=course_fiz.id,
            title="FIZ102 Bütünleme Sınavı",
            exam_type="resit",
            exam_date=datetime.combine(
                today + timedelta(days=20), datetime.min.time(), tzinfo=timezone.utc
            ).replace(hour=9, minute=30),
            location="Fen Fakültesi A-101",
            weight_percent=50.0,
            status="upcoming",
        ),
    ]
    db.add_all(exams)
    db.flush()

    topics = [
        # MAT201
        ExamTopic(
            course_id=course_mat.id,
            exam_id=exams[0].id,
            title="1. Mertebe Ayrılabilir & Lineer Denklemler",
            status="done",
            solved_past_paper=True,
            notes="İntegrasyon çarpanı örnekleri oturdu.",
            sort_order=1,
        ),
        ExamTopic(
            course_id=course_mat.id,
            exam_id=exams[0].id,
            title="2. Mertebe Sabit Katsayılı Homojen / Homojen Olmayan",
            status="review",
            solved_past_paper=True,
            notes="Parametrelerin değişimi yöntemini bir kez daha çöz.",
            sort_order=2,
        ),
        ExamTopic(
            course_id=course_mat.id,
            exam_id=exams[0].id,
            title="Laplace Dönüşümleri ve Ters Laplace",
            status="in_progress",
            solved_past_paper=False,
            notes="Birim basamak fonksiyonu ve konvolüsyon teoremi çalışılacak.",
            sort_order=3,
        ),
        ExamTopic(
            course_id=course_mat.id,
            exam_id=exams[0].id,
            title="Seri Çözümleri & Sistemler",
            status="todo",
            solved_past_paper=False,
            sort_order=4,
        ),
        # BLM204
        ExamTopic(
            course_id=course_blm.id,
            exam_id=exams[1].id,
            title="Bağlı Listeler, Yığın ve Kuyruk Karmaşıklıkları",
            status="done",
            solved_past_paper=True,
            sort_order=1,
        ),
        ExamTopic(
            course_id=course_blm.id,
            exam_id=exams[1].id,
            title="AVL ve Kırmızı-Siyah Ağaç Rotasyonları",
            status="done",
            solved_past_paper=True,
            notes="Çift rotasyon çizim pratikleri tamam.",
            sort_order=2,
        ),
        ExamTopic(
            course_id=course_blm.id,
            exam_id=exams[1].id,
            title="Graf Algoritmaları (BFS, DFS, Dijkstra, MST)",
            status="review",
            solved_past_paper=False,
            notes="Kruskal ve Prim adım adım tablo çizimi yapılacak.",
            sort_order=3,
        ),
        ExamTopic(
            course_id=course_blm.id,
            exam_id=exams[1].id,
            title="Hash Tabloları ve Çarpışma Çözüm Yöntemleri",
            status="in_progress",
            solved_past_paper=False,
            sort_order=4,
        ),
        # FIZ102
        ExamTopic(
            course_id=course_fiz.id,
            exam_id=exams[2].id,
            title="Elektrik Alan ve Gauss Yasası",
            status="done",
            solved_past_paper=True,
            sort_order=1,
        ),
        ExamTopic(
            course_id=course_fiz.id,
            exam_id=exams[2].id,
            title="Elektrik Potansiyel & Sığaçlar",
            status="in_progress",
            solved_past_paper=False,
            sort_order=2,
        ),
        ExamTopic(
            course_id=course_fiz.id,
            exam_id=exams[2].id,
            title="RC Devreleri ve Kirchhoff Kuralları",
            status="todo",
            solved_past_paper=False,
            notes="Zaman sabiti grafikleri sık çıkıyor.",
            sort_order=3,
        ),
        ExamTopic(
            course_id=course_fiz.id,
            exam_id=exams[2].id,
            title="Manyetik Alan, Ampere ve Faraday Yasası",
            status="todo",
            solved_past_paper=False,
            sort_order=4,
        ),
    ]
    db.add_all(topics)

    # 3. Habits + Multi-Day Logs for Live Streaks (Modül 9)
    habits = [
        Habit(
            phase_id=phase_rest.id,
            title="Sabah 500 ml su & 10 dk gün ışığı",
            icon="droplet",
            category="reset",
            frequency="daily",
            target_count=1,
            color_token="sage",
            sort_order=1,
        ),
        Habit(
            phase_id=phase_rest.id,
            title="90 dk kesintisiz derin çalışma bloğu",
            icon="clock",
            category="academic",
            frequency="daily",
            target_count=1,
            color_token="indigo",
            sort_order=2,
        ),
        Habit(
            phase_id=phase_rest.id,
            title="30 dk yürüyüş veya mobilite",
            icon="activity",
            category="fitness",
            frequency="daily",
            target_count=1,
            color_token="terracotta",
            sort_order=3,
        ),
        Habit(
            phase_id=phase_rest.id,
            title="23:00 sonrası ekransız sakinleşme",
            icon="moon",
            category="mental",
            frequency="daily",
            target_count=1,
            color_token="plum",
            sort_order=4,
        ),
        Habit(
            phase_id=phase_rest.id,
            title="Akşam 3 satır günlük yansıması",
            icon="feather",
            category="mental",
            frequency="daily",
            target_count=1,
            color_token="olive",
            sort_order=5,
        ),
    ]
    db.add_all(habits)
    db.flush()

    # Seed realistic 5-day streak history so the 7-day habit check-in matrix shines immediately
    habit_logs: list[HabitLog] = []
    streak_offsets = {
        0: [0, 1, 2, 3, 4],  # 5 günlük seri
        1: [0, 1, 2, 3],     # 4 günlük seri
        2: [1, 2, 3, 5],     # Dün dahil 3 günlük aktif seri (bugün henüz açık)
        3: [1, 2, 4],        # 2 günlük seri
        4: [1, 3, 4],        # Dün tamamlandı (1 günlük seri)
    }
    for idx, offsets in streak_offsets.items():
        for offset in offsets:
            habit_logs.append(
                HabitLog(
                    habit_id=habits[idx].id,
                    log_date=today - timedelta(days=offset),
                    completed_count=1,
                    is_completed=True,
                )
            )
    db.add_all(habit_logs)

    # 4. Time-Blocked Tasks for Today (Modül 6)
    tasks = [
        Task(
            phase_id=phase_rest.id,
            title="Sabah 15 dk güneş ışığı, 500 ml su ve çalışma masasını sadeleştir",
            category="reset",
            priority="medium",
            status="done",
            time_block="morning",
            sort_order=1,
            due_date=today,
            scheduled_time="08:00",
            estimated_minutes=20,
            energy_level="medium",
            completed_at=now_utc - timedelta(hours=5),
        ),
        Task(
            phase_id=phase_rest.id,
            course_id=course_blm.id,
            title="BLM204 Graf algoritmaları özet kartlarını gözden geçir",
            category="academic",
            priority="medium",
            status="done",
            time_block="morning",
            sort_order=2,
            due_date=today,
            scheduled_time="09:15",
            estimated_minutes=50,
            energy_level="high",
            completed_at=now_utc - timedelta(hours=3),
        ),
        Task(
            phase_id=phase_rest.id,
            course_id=course_mat.id,
            title="MAT201 Laplace dönüşümü 12 çıkmış soru çöz",
            description="Zamanlayıcı ile tek blokta çözüm + hata analizi.",
            category="academic",
            priority="high",
            status="todo",
            time_block="midday",
            sort_order=1,
            due_date=today,
            scheduled_time="11:30",
            estimated_minutes=75,
            energy_level="high",
            is_frog=True,
        ),
        Task(
            phase_id=phase_rest.id,
            title="40 dk açık hava tempolu yürüyüş ve omuz mobilitesi",
            category="fitness",
            priority="medium",
            status="done",
            time_block="afternoon",
            sort_order=1,
            due_date=today,
            scheduled_time="16:00",
            estimated_minutes=40,
            energy_level="medium",
            completed_at=now_utc - timedelta(hours=1),
        ),
        Task(
            phase_id=phase_rest.id,
            title="Yarın için protein ağırlıklı öğün hazırlığı yap",
            category="nutrition",
            priority="low",
            status="todo",
            time_block="evening",
            sort_order=1,
            due_date=today,
            scheduled_time="19:30",
            estimated_minutes=30,
            energy_level="low",
        ),
        Task(
            phase_id=phase_rest.id,
            title="10 dk nefes egzersizi ve akşam reset notu",
            category="mental",
            priority="medium",
            status="todo",
            time_block="evening",
            sort_order=2,
            due_date=today,
            scheduled_time="22:30",
            estimated_minutes=15,
            energy_level="low",
        ),
        Task(
            phase_id=phase_rest.id,
            title="Hafta sonu kahve buluşması için yakın arkadaşına mesaj at",
            category="social",
            priority="low",
            status="todo",
            time_block="anytime",
            sort_order=1,
            due_date=today,
            estimated_minutes=5,
            energy_level="low",
        ),
    ]
    db.add_all(tasks)
    db.flush()

    # 5. Study Sessions (Today + recent days for Modül 8 weekly chart)
    study_sessions = [
        StudySession(
            course_id=course_blm.id,
            task_id=tasks[1].id,
            session_date=today,
            started_at=now_utc - timedelta(hours=4, minutes=15),
            ended_at=now_utc - timedelta(hours=3, minutes=25),
            duration_minutes=50,
            technique="deep_work",
            focus_rating=5,
            topic="Dijkstra & BFS/DFS karmaşıklık analizi",
            notes="Telefon uçak modundayken odak oldukça yüksekti.",
        ),
        StudySession(
            course_id=course_mat.id,
            session_date=today,
            started_at=now_utc - timedelta(hours=2, minutes=40),
            ended_at=now_utc - timedelta(hours=2, minutes=15),
            duration_minutes=25,
            technique="pomodoro",
            focus_rating=4,
            topic="Ters Laplace kesirlere ayırma tekrarı",
        ),
        StudySession(
            course_id=course_mat.id,
            session_date=today - timedelta(days=1),
            started_at=now_utc - timedelta(days=1, hours=2),
            ended_at=now_utc - timedelta(days=1, hours=1, minutes=10),
            duration_minutes=50,
            technique="deep_work",
            focus_rating=4,
            topic="2. Mertebe Sabit Katsayılı Denklemler",
        ),
        StudySession(
            course_id=course_fiz.id,
            session_date=today - timedelta(days=2),
            started_at=now_utc - timedelta(days=2, hours=3),
            ended_at=now_utc - timedelta(days=2, hours=2, minutes=10),
            duration_minutes=50,
            technique="review",
            focus_rating=4,
            topic="Gauss Yasası simetrik yük dağılımları",
        ),
    ]
    db.add_all(study_sessions)

    # 6. Wellness
    workout = WorkoutLog(
        log_date=today,
        title="Açık Hava Tempolu Yürüyüş + Esneme",
        workout_type="walk",
        duration_minutes=40,
        intensity="moderate",
        calories_burned=230,
        perceived_exertion=5,
        notes="Öğle molasında zihni açtı.",
    )
    nutrition = NutritionLog(
        log_date=today,
        meal_type="breakfast",
        title="Yumurtalı yulaf tabağı, avokado ve filtre kahve",
        calories=540,
        protein_g=32.0,
        carbs_g=48.0,
        fat_g=22.0,
        quality_score=5,
    )
    biometric = DailyBiometric(
        log_date=today,
        sleep_hours=7.5,
        sleep_quality=4,
        bed_time="23:30",
        wake_time="07:00",
        water_ml=1750,
        steps=6420,
        caffeine_mg=120,
        screen_free_evening=False,
        notes="Sabah dinç uyanıldı.",
    )
    db.add_all([workout, nutrition, biometric])

    # 7. Mood & Journal
    mood = MoodEntry(
        entry_date=today,
        recorded_at=now_utc - timedelta(hours=2),
        mood_score=4,
        energy_score=4,
        stress_score=2,
        clarity_score=4,
        emotion_tags="sakin,odaklı,umutlu",
        coping_action="Derin çalışma öncesi kısa yürüyüş",
    )
    journal = JournalEntry(
        entry_date=today,
        entry_type="reset_reflection",
        title="Dinlenme & Sistem Kurma 4. Gün — Ritmi Yakalamak",
        content=(
            "Bugün ekran süresini azaltıp günü zaman bloklarına bölmek kaygımı belirgin "
            "şekilde düşürdü. Küçük ama tutarlı bloklar panik hissini yok ediyor."
        ),
        gratitude_items="Sakin bir sabah, düzenli uyku, temiz çalışma masası",
        win_of_day="BLM204 graf tekrarını bölünmeden bitirdim.",
        tomorrow_intention="MAT201 Laplace sorularını öğle bloğunda tamamlamak.",
        is_pinned=True,
    )
    db.add_all([mood, journal])

    db.commit()

    created_counts = {
        "phases": 3,
        "phase_milestones": len(milestones),
        "courses": 3,
        "exams": len(exams),
        "exam_topics": len(topics),
        "habits": len(habits),
        "habit_logs": len(habit_logs),
        "tasks": len(tasks),
        "study_sessions": len(study_sessions),
        "workout_logs": 1,
        "nutrition_logs": 1,
        "daily_biometrics": 1,
        "mood_entries": 1,
        "journal_entries": 1,
    }
    return True, created_counts
