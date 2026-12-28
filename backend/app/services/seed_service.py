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
    SocialEvent,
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
            SocialEvent,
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

    # 6. Wellness — 2 Haftalık Full Body (Çar/Cum/Paz), 7 Günlük Beslenme ve 14 Günlük Uyku/Enerji
    this_monday = today - timedelta(days=today.weekday())
    prev_monday = this_monday - timedelta(days=7)

    workout_seeds: list[WorkoutLog] = [
        # Geçen hafta tamamlanan 3 Full Body seansı
        WorkoutLog(
            log_date=prev_monday + timedelta(days=2),
            scheduled_date=prev_monday + timedelta(days=2),
            plan_day="wed",
            template_key="full_body_a",
            is_completed=True,
            title="Full Body A (Kuvvet Odaklı)",
            workout_type="full_body",
            duration_minutes=55,
            intensity="high",
            perceived_exertion=8,
            notes="Squat 4x8 (60kg) • Dumbbell Bench 4x10 • Row 4x10 • Plank 3x60sn. Form çok iyiydi.",
        ),
        WorkoutLog(
            log_date=prev_monday + timedelta(days=4),
            scheduled_date=prev_monday + timedelta(days=4),
            plan_day="fri",
            template_key="full_body_b",
            is_completed=True,
            title="Full Body B (Kondisyon / MetCon + Kum Torbası)",
            workout_type="punching_bag",
            duration_minutes=50,
            intensity="high",
            perceived_exertion=8,
            notes="4x3 dk kum torbası kombinasyonları + 4 tur kettlebell swing & burpee devresi. Ter attırdı.",
        ),
        WorkoutLog(
            log_date=prev_monday + timedelta(days=6),
            scheduled_date=prev_monday + timedelta(days=6),
            plan_day="sun",
            template_key="full_body_c",
            is_completed=True,
            title="Full Body C (Denge & Ağırlık)",
            workout_type="full_body",
            duration_minutes=50,
            intensity="moderate",
            perceived_exertion=7,
            notes="Romanian Deadlift 4x10 • Bulgarian Split Squat 3x10 • Pull-up 4x6 • 10 dk mobilite.",
        ),
        # Bu haftanın 3 Full Body planı (geçmiş günler tamamlandı, bugün/gelecek planlı)
        WorkoutLog(
            log_date=this_monday + timedelta(days=2),
            scheduled_date=this_monday + timedelta(days=2),
            plan_day="wed",
            template_key="full_body_a",
            is_completed=(this_monday + timedelta(days=2)) < today,
            title="Full Body A (Kuvvet Odaklı)",
            workout_type="full_body",
            duration_minutes=55,
            intensity="high",
            perceived_exertion=7 if (this_monday + timedelta(days=2)) < today else None,
            notes="Squat 4x8 • Bench Press 4x10 • Row 4x10 • Overhead Press 3x10 • Plank 3x60sn",
        ),
        WorkoutLog(
            log_date=this_monday + timedelta(days=4),
            scheduled_date=this_monday + timedelta(days=4),
            plan_day="fri",
            template_key="full_body_b",
            is_completed=(this_monday + timedelta(days=4)) < today,
            title="Full Body B (Kondisyon / MetCon + Kum Torbası)",
            workout_type="punching_bag",
            duration_minutes=50,
            intensity="high",
            perceived_exertion=8 if (this_monday + timedelta(days=4)) < today else None,
            notes="Kum torbası 4x3 dk + MetCon 4 tur (Kettlebell Swing, Squat Jump, Şınav) + soğuma",
        ),
        WorkoutLog(
            log_date=this_monday + timedelta(days=6),
            scheduled_date=this_monday + timedelta(days=6),
            plan_day="sun",
            template_key="full_body_c",
            is_completed=(this_monday + timedelta(days=6)) < today,
            title="Full Body C (Denge & Ağırlık)",
            workout_type="full_body",
            duration_minutes=50,
            intensity="moderate",
            perceived_exertion=7 if (this_monday + timedelta(days=6)) < today else None,
            notes="Romanian Deadlift 4x10 • Split Squat 3x10 • Pull-up 4x8 • Core & Kalça Mobilitesi",
        ),
    ]
    # Bugün Çar/Cum/Paz değilse bugüne hafif bir yürüyüş & mobilite kaydı da ekle
    if today.weekday() not in (2, 4, 6):
        workout_seeds.append(
            WorkoutLog(
                log_date=today,
                scheduled_date=today,
                plan_day="custom",
                is_completed=True,
                title="Açık Hava Tempolu Yürüyüş + Omuz Mobilitesi",
                workout_type="walk",
                duration_minutes=35,
                intensity="low",
                perceived_exertion=4,
                notes="Dinlenme gününde zihni açan sakin yürüyüş.",
            )
        )

    nutrition_seeds: list[NutritionLog] = [
        NutritionLog(
            log_date=today,
            meal_type="breakfast",
            title="Yumurtalı yulaf tabağı, avokado ve filtre kahve",
            protein_focus=True,
            veggie_focus=True,
            calories=540,
            protein_g=32.0,
            quality_score=5,
            notes="3 yumurta + yeşillik + tam buğday ekmek",
        ),
        NutritionLog(
            log_date=today,
            meal_type="lunch",
            title="Izgara tavuklu kinoa & bol yeşillikli kase",
            protein_focus=True,
            veggie_focus=True,
            calories=660,
            protein_g=46.0,
            quality_score=5,
            notes="Zeytinyağlı brokoli ve roka eklendi",
        ),
        NutritionLog(
            log_date=today,
            meal_type="snack",
            title="Süzme yoğurt, ceviz ve yaban mersini",
            protein_focus=True,
            veggie_focus=False,
            calories=260,
            protein_g=16.0,
            quality_score=4,
        ),
    ]
    # Son 6 güne dengeli öğün kayıtları
    for day_offset in range(1, 7):
        past_day = today - timedelta(days=day_offset)
        nutrition_seeds.append(
            NutritionLog(
                log_date=past_day,
                meal_type="lunch",
                title="Protein ağırlıklı dengeli öğle tabağı",
                protein_focus=True,
                veggie_focus=(day_offset % 2 == 1),
                quality_score=4,
            )
        )
        if day_offset % 2 == 0:
            nutrition_seeds.append(
                NutritionLog(
                    log_date=past_day,
                    meal_type="dinner",
                    title="Zeytinyağlı sebze & mercimek çorbası",
                    protein_focus=False,
                    veggie_focus=True,
                    quality_score=4,
                )
            )

    # Son 14 günün uyku, enerji ve su biyometrisi (trend grafiği için)
    sleep_pattern = [
        ("23:30", "07:00", 7.5, 4, 4, 1750, "Sabah dinç uyanıldı."),
        ("23:15", "07:00", 7.8, 4, 4, 2450, "Akşam ekranı erken kapattım."),
        ("00:10", "07:10", 7.0, 3, 3, 2100, "Geç yattığım için öğlen hafif yorgunluk."),
        ("23:20", "07:20", 8.0, 5, 5, 2600, "Harika toparlanma."),
        ("23:45", "07:15", 7.5, 4, 4, 2300, None),
        ("00:30", "07:00", 6.5, 3, 3, 1900, "Sınav stresiyle uyku bölündü."),
        ("23:10", "07:10", 8.0, 5, 4, 2550, "Spor sonrası derin uyku."),
        ("23:30", "07:15", 7.8, 4, 4, 2400, None),
        ("23:50", "07:05", 7.3, 4, 3, 2150, None),
        ("23:00", "07:00", 8.0, 5, 5, 2700, "En yüksek odak günü."),
        ("00:20", "07:00", 6.7, 3, 3, 1850, None),
        ("23:35", "07:20", 7.8, 4, 4, 2350, None),
        ("23:25", "07:10", 7.8, 4, 4, 2500, None),
        ("23:40", "07:00", 7.3, 4, 3, 2200, "Reset başlangıç günü."),
    ]
    biometric_seeds: list[DailyBiometric] = []
    for idx, (s_time, w_time, s_hours, s_qual, energy, water, note) in enumerate(sleep_pattern):
        b_day = today - timedelta(days=idx)
        biometric_seeds.append(
            DailyBiometric(
                log_date=b_day,
                sleep_time=s_time,
                bed_time=s_time,
                wake_time=w_time,
                sleep_hours=s_hours,
                sleep_quality=s_qual,
                energy_level=energy,
                water_ml=water,
                steps=6420 if idx == 0 else 5800 + (idx * 220) % 3200,
                caffeine_mg=120 if idx == 0 else None,
                screen_free_evening=(s_qual >= 4),
                notes=note,
            )
        )

    db.add_all(workout_seeds)
    db.add_all(nutrition_seeds)
    db.add_all(biometric_seeds)

    # 7. Mood (12 Günlük), Social/Hobby Planları & Journal (3 Tür)
    mood_pattern = [
        (0, 4, 4, 2, "Odaklı", "Sabah zaman bloklarını sakin biçimde tamamlamak iyi geldi."),
        (1, 4, 4, 2, "Sakin", "Açık havada tempolu yürüyüş ve erken uyku zihnimi açtı."),
        (2, 3, 3, 3, "Yorgun", "Kısa kahve molası ve 15 dk nefes egzersizi rahatlattı."),
        (3, 5, 5, 1, "Keyifli", "Full Body sonrası enerji tavan yaptı, yakın arkadaşımla konuştum."),
        (4, 4, 4, 2, "Odaklı", "Laplace konusunda takıldığım yerleri çözmek özgüven verdi."),
        (5, 2, 2, 4, "Gergin", "Beyin boşaltma sayfasına kaygılarımı yazmak yükümü hafifletti."),
        (6, 4, 4, 2, "Sakin", "Pazar günü telefonsuz uzun kahvaltı çok iyi geldi."),
        (7, 4, 3, 2, "Odaklı", "Pomodoro 50/10 ritmine kolay girdim."),
        (8, 3, 3, 3, "Yorgun", "Kendime izin verip akşam 20 dk esneme yaptım."),
        (9, 5, 5, 1, "Keyifli", "Akrilik eskiz denemesi zihnimi bambaşka bir alana taşıdı."),
        (10, 3, 3, 4, "Bunaltıcı", "Büt konularını küçük parçalara bölmek panik hissini azalttı."),
        (11, 4, 4, 2, "Sakin", "Resetlenme protokolünün ilk günü temiz bir başlangıç oldu."),
    ]
    mood_seeds: list[MoodEntry] = []
    for offset, m_score, e_score, s_score, tag, good_note in mood_pattern:
        mood_seeds.append(
            MoodEntry(
                entry_date=today - timedelta(days=offset),
                recorded_at=now_utc - timedelta(days=offset, hours=2),
                mood_score=m_score,
                energy_score=e_score,
                stress_score=s_score,
                clarity_score=min(5, m_score),
                mood_tag=tag,
                good_thing_note=good_note,
                emotion_tags=tag,
            )
        )

    social_seeds: list[SocialEvent] = [
        SocialEvent(
            title="Büt Sonrası Yakın Arkadaşlarla Uzun Kahvaltı & Kutlama",
            event_date=today + timedelta(days=21),
            category="friends",
            is_post_exam=True,
            notes="Sınavlar biter bitmez sahilde telefonsuz, bol sohbetli kutlama kahvaltısı.",
            is_completed=False,
        ),
        SocialEvent(
            title="Akrilik Resim & Eskiz Defteri Akşamı",
            event_date=today + timedelta(days=5),
            category="hobby",
            is_post_exam=False,
            notes="Sadece 45 dk sakin müzik eşliğinde renk çalışması — sonuç baskısı olmadan.",
            is_completed=False,
        ),
        SocialEvent(
            title="Sessiz Kafe Kitap Okuma & Serbest Yazı Seansı",
            event_date=today + timedelta(days=12),
            category="hobby",
            is_post_exam=True,
            notes="Yeni roman + defter; ders dışı zihin besleme zamanı.",
            is_completed=False,
        ),
        SocialEvent(
            title="Yarım Gün Dijital Detoks & Orman Yürüyüşü",
            event_date=today + timedelta(days=23),
            category="rest",
            is_post_exam=True,
            notes="Telefon uçak modunda; büyük reset fazının başlangıç ritüeli.",
            is_completed=False,
        ),
        SocialEvent(
            title="Akşamüstü Kahve & Kısa Sohbet Buluşması",
            event_date=today - timedelta(days=2),
            category="friends",
            is_post_exam=False,
            notes="Ders temposunun ortasında 1 saatlik nefes alma molası harika geldi.",
            is_completed=True,
        ),
    ]

    journal_seeds: list[JournalEntry] = [
        JournalEntry(
            entry_date=today,
            entry_type="daily",
            title="Ritmi Yakalamak — Sakin ve Dengeli Gün",
            content=(
                "Bugün günü zaman bloklarına ayırmak ve ekran süresini azaltmak kaygımı "
                "belirgin şekilde düşürdü. Kendime büyük hedefler yerine uygulanabilir küçük "
                "bloklar koyduğumda hem akademik hem bedensel ritmim çok daha akıcı oluyor."
            ),
            win_of_day="BLM204 graf tekrarını bölünmeden bitirdim.",
            tomorrow_intention="MAT201 Laplace sorularını öğle bloğunda tamamlamak.",
            is_pinned=True,
        ),
        JournalEntry(
            entry_date=today - timedelta(days=1),
            entry_type="brain_dump",
            title="Zihin Boşaltma — Büt Öncesi Düşünceler",
            content=(
                "Kafamda aynı anda 3 ders, uyku düzeni ve spor dönüp duruyordu. Hepsini tek "
                "günde mükemmel yapmak zorunda değilim. Çarşamba-Cuma-Pazar spor sabit, her gün "
                "2 temiz 50 dakikalık odak bloğu yeterli. Geri kalanı gürültü — bırak gitsin."
            ),
            is_pinned=False,
        ),
        JournalEntry(
            entry_date=today - timedelta(days=3),
            entry_type="weekly_review",
            title=f"Haftalık Değerlendirme — {(today - timedelta(days=3)).isoformat()}",
            content=(
                "1. Bu hafta ne iyi gitti?\n"
                "Uyku saatimi 23:30 civarına çekmek ve 3 Full Body seansını tamamlamak enerjimi "
                "gözle görülür şekilde yükseltti.\n\n"
                "2. Neyi esnetmeliyim?\n"
                "Yorgun günlerde 6 saat odak hedefini zorlamak yerine 2 kaliteli bloğa razı olup "
                "suçluluk duymadan dinlenmeliyim.\n\n"
                "3. Gelecek haftanın tek önceliği ne?\n"
                "MAT201 Laplace ve FIZ102 Gauss çıkmış sorularını sakin bir tempoyla kapatmak."
            ),
            is_pinned=False,
        ),
    ]

    db.add_all(mood_seeds)
    db.add_all(social_seeds)
    db.add_all(journal_seeds)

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
        "workout_logs": len(workout_seeds),
        "nutrition_logs": len(nutrition_seeds),
        "daily_biometrics": len(biometric_seeds),
        "mood_entries": len(mood_seeds),
        "social_events": len(social_seeds),
        "journal_entries": len(journal_seeds),
    }
    return True, created_counts
