"""User preferences, JSON full backup/restore, and UTF-8 BOM CSV export service (Modül 20)."""

from __future__ import annotations

import csv
import io
import json
from datetime import date, datetime, timezone
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import Date, DateTime, func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import (
    Book,
    BudgetEntry,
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
    UserPreference,
    VisionItem,
    WishlistItem,
    WorkoutLog,
)
from app.schemas import (
    BackupPayload,
    BackupRunResponse,
    ImportBackupRequest,
    ImportBackupResponse,
    UserPreferencesRead,
    UserPreferencesUpdate,
    WipeAllRequest,
    WipeAllResponse,
)
from app.services import backup_service

# Parent-first topological order ensuring foreign-key integrity during backup & restore
BACKUP_TABLE_MODELS: tuple[tuple[str, type[Any]], ...] = (
    ("phases", Phase),
    ("phase_milestones", PhaseMilestone),
    ("courses", Course),
    ("exams", Exam),
    ("exam_topics", ExamTopic),
    ("habits", Habit),
    ("habit_logs", HabitLog),
    ("tasks", Task),
    ("study_sessions", StudySession),
    ("workout_logs", WorkoutLog),
    ("nutrition_logs", NutritionLog),
    ("daily_biometrics", DailyBiometric),
    ("mood_entries", MoodEntry),
    ("social_events", SocialEvent),
    ("journal_entries", JournalEntry),
    ("books", Book),
    ("vision_items", VisionItem),
    ("budget_entries", BudgetEntry),
    ("wishlist_items", WishlistItem),
    ("user_preferences", UserPreference),
)

CSV_TABLE_ALIASES: dict[str, tuple[str, type[Any]]] = {
    "tasks": ("tasks", Task),
    "workouts": ("workout_logs", WorkoutLog),
    "workout_logs": ("workout_logs", WorkoutLog),
    "study_sessions": ("study_sessions", StudySession),
    "mood_entries": ("mood_entries", MoodEntry),
    "journal_entries": ("journal_entries", JournalEntry),
}

_VALID_DAYS = {"mon", "tue", "wed", "thu", "fri", "sat", "sun"}
_VALID_PALETTES = {
    "velvet_plum",
    "powder_lilac",
    "berry_cream",
    "midnight_lavender",
}


def _get_or_create_preference_row(db: Session) -> UserPreference:
    row = db.execute(select(UserPreference).order_by(UserPreference.id.asc()).limit(1)).scalar_one_or_none()
    if row is None:
        row = UserPreference(
            daily_water_target_ml=2500,
            default_pomodoro_preset="50/10",
            workout_days_json='["wed","fri","sun"]',
            flex_energy_threshold=2,
            flex_sleep_threshold=6.0,
            flex_stress_threshold=4,
            flex_mode_enabled=False,
            theme_palette="velvet_plum",
            sound_effects_enabled=False,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def _parse_workout_days(raw_json: str) -> list[str]:
    try:
        parsed = json.loads(raw_json)
        if isinstance(parsed, list):
            cleaned = [str(d) for d in parsed if str(d) in _VALID_DAYS]
            if cleaned:
                return cleaned
    except Exception:
        pass
    return ["wed", "fri", "sun"]


def get_preferences(db: Session) -> UserPreferencesRead:
    row = _get_or_create_preference_row(db)
    palette = row.theme_palette if row.theme_palette in _VALID_PALETTES else "velvet_plum"
    return UserPreferencesRead(
        daily_water_target_ml=row.daily_water_target_ml,
        default_pomodoro_preset=row.default_pomodoro_preset,  # type: ignore[arg-type]
        workout_days=_parse_workout_days(row.workout_days_json),  # type: ignore[arg-type]
        flex_energy_threshold=row.flex_energy_threshold,
        flex_sleep_threshold=row.flex_sleep_threshold,
        flex_stress_threshold=row.flex_stress_threshold,
        flex_mode_enabled=row.flex_mode_enabled,
        theme_palette=palette,  # type: ignore[arg-type]
        sound_effects_enabled=bool(row.sound_effects_enabled),
    )


def update_preferences(
    db: Session, payload: UserPreferencesUpdate
) -> UserPreferencesRead:
    row = _get_or_create_preference_row(db)
    updates = payload.model_dump(exclude_unset=True)

    if "workout_days" in updates and updates["workout_days"] is not None:
        unique_days = [d for d in dict.fromkeys(updates["workout_days"]) if d in _VALID_DAYS]
        row.workout_days_json = json.dumps(unique_days or ["wed", "fri", "sun"])
        updates.pop("workout_days", None)

    for field, value in updates.items():
        setattr(row, field, value)

    # Also keep active Phase water target aligned if user explicitly changed daily_water_target_ml
    if "daily_water_target_ml" in updates and updates["daily_water_target_ml"] is not None:
        active_phase = db.execute(
            select(Phase).where(Phase.is_active.is_(True)).limit(1)
        ).scalar_one_or_none()
        if active_phase is not None:
            active_phase.target_water_ml = int(updates["daily_water_target_ml"])

    db.commit()
    db.refresh(row)
    return get_preferences(db)


def _serialize_row(obj: Any) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for col in obj.__table__.columns:
        val = getattr(obj, col.name)
        if isinstance(val, datetime):
            out[col.name] = val.isoformat()
        elif isinstance(val, date):
            out[col.name] = val.isoformat()
        else:
            out[col.name] = val
    return out


def export_full_json(db: Session) -> BackupPayload:
    """Serialize all Personal OS SQLite tables into a structured backup JSON object."""
    data: dict[str, list[dict[str, Any]]] = {}
    counts: dict[str, int] = {}

    for table_name, model in BACKUP_TABLE_MODELS:
        rows = list(db.execute(select(model).order_by(model.id.asc())).scalars())
        serialized = [_serialize_row(r) for r in rows]
        data[table_name] = serialized
        counts[table_name] = len(serialized)

    return BackupPayload(
        app_name=settings.app_name,
        app_version=settings.app_version,
        schema_version=1,
        exported_at=datetime.now(timezone.utc),
        table_counts=counts,
        data=data,
    )


def export_table_csv(db: Session, table_key: str) -> tuple[str, str]:
    """Export one selected table as UTF-8 BOM CSV (Excel-safe Turkish characters)."""
    resolved = CSV_TABLE_ALIASES.get(table_key.strip().lower())
    if resolved is None:
        allowed = ", ".join(sorted({"tasks", "workouts", "study_sessions", "mood_entries", "journal_entries"}))
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Desteklenmeyen tablo: '{table_key}'. Geçerli tablolar: {allowed}",
        )

    canonical_name, model = resolved
    rows = list(db.execute(select(model).order_by(model.id.asc())).scalars())
    columns = [col.name for col in model.__table__.columns]

    buffer = io.StringIO()
    # UTF-8 BOM — Windows/macOS Excel'de Türkçe karakterlerin düzgün açılması için
    buffer.write("\ufeff")
    writer = csv.DictWriter(buffer, fieldnames=columns, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow(_serialize_row(row))

    filename = f"personal-os-{canonical_name}-{date.today().isoformat()}.csv"
    return filename, buffer.getvalue()


def _coerce_column_value(col: Any, value: Any) -> Any:
    if value is None:
        return None
    if isinstance(col.type, DateTime):
        if isinstance(value, datetime):
            return value
        if isinstance(value, str):
            normalized = value.replace("Z", "+00:00")
            dt = datetime.fromisoformat(normalized)
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    elif isinstance(col.type, Date):
        if isinstance(value, date) and not isinstance(value, datetime):
            return value
        if isinstance(value, str):
            return date.fromisoformat(value[:10])
    return value


def import_full_json(
    db: Session, payload: ImportBackupRequest
) -> ImportBackupResponse:
    """Validate and restore a JSON backup transactionally across all Personal OS tables."""
    if not payload.data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Yedek dosyasında geri yüklenecek veri ('data') bulunamadı.",
        )

    known_tables = {name for name, _ in BACKUP_TABLE_MODELS}
    matched_tables = known_tables.intersection(payload.data.keys())
    if not matched_tables:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Geçersiz yedek dosyası: Personal OS tablolarından hiçbiri eşleşmedi.",
        )

    restored_counts: dict[str, int] = {}

    try:
        # Clear in reverse FK order
        for _, model in reversed(BACKUP_TABLE_MODELS):
            db.query(model).delete()
        db.flush()

        # Restore in parent-first FK order
        for table_name, model in BACKUP_TABLE_MODELS:
            raw_rows = payload.data.get(table_name, [])
            if not isinstance(raw_rows, list):
                continue
            columns_map = {col.name: col for col in model.__table__.columns}
            count = 0
            for raw_item in raw_rows:
                if not isinstance(raw_item, dict):
                    continue
                clean_kwargs: dict[str, Any] = {}
                for col_name, col in columns_map.items():
                    if col_name in raw_item:
                        clean_kwargs[col_name] = _coerce_column_value(col, raw_item[col_name])
                db.add(model(**clean_kwargs))
                count += 1
            db.flush()
            restored_counts[table_name] = count

        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Yedek geri yüklenirken veri doğrulama hatası oluştu: {exc}",
        ) from exc

    total = sum(restored_counts.values())
    return ImportBackupResponse(
        status="restored",
        restored_counts=restored_counts,
        total_records=total,
        message=f"Yedek başarıyla geri yüklendi ({total} kayıt).",
    )


def wipe_all_data(db: Session, payload: WipeAllRequest) -> WipeAllResponse:
    """Safely wipe all 16 ORM tables in reverse FK order and restore clean default preferences.

    Requires explicit confirmation (`confirm=True` and `confirmation_text="SIFIRLA"`) and
    automatically takes a pre-wipe WAL-safe SQLite snapshot before removing records.
    """
    if payload.confirm is not True or payload.confirmation_text.strip() != "SIFIRLA":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail='Güvenlik doğrulaması başarısız. Tüm verileri temizlemek için confirm=true ve confirmation_text="SIFIRLA" gereklidir.',
        )

    # 1. Silme işleminden önce anlık 'pre_wipe' SQLite güvenlik yedeği al
    src_path = backup_service.resolve_sqlite_path_from_session(db)
    if src_path is not None:
        backup_result = backup_service.run_daily_backup(
            force=True,
            label="pre_wipe",
            source_db_path=src_path,
        )
    else:
        backup_result = BackupRunResponse(
            status="skipped",
            backup=None,
            pruned_count=0,
            message="Aktif yerel SQLite dosyası bulunamadığı için silme öncesi yedek atlandı.",
        )

    # 2. Tüm 20 ORM tablosunu yabancı anahtar (FK) sırasının tersine göre sil ve tercihleri sıfırla
    deleted_counts: dict[str, int] = {}
    try:
        for table_name, model in reversed(BACKUP_TABLE_MODELS):
            deleted = db.query(model).delete(synchronize_session=False)
            deleted_counts[table_name] = int(deleted)
        db.flush()

        # Temiz varsayılan UserPreference kaydını yeniden oluştur
        clean_pref = UserPreference(
            daily_water_target_ml=2500,
            default_pomodoro_preset="50/10",
            workout_days_json='["wed","fri","sun"]',
            flex_energy_threshold=2,
            flex_sleep_threshold=6.0,
            flex_stress_threshold=4,
            flex_mode_enabled=False,
            theme_palette="velvet_plum",
            sound_effects_enabled=False,
        )
        db.add(clean_pref)
        db.commit()
        db.refresh(clean_pref)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Veriler sıfırlanırken beklenmeyen bir hata oluştu: {exc}",
        ) from exc

    remaining_counts: dict[str, int] = {}
    for table_name, model in BACKUP_TABLE_MODELS:
        remaining_counts[table_name] = int(
            db.execute(select(func.count()).select_from(model)).scalar_one()
        )

    total_deleted = sum(deleted_counts.values())
    prefs_read = get_preferences(db)
    backup_note = (
        f" Silme öncesi yedek alındı: {backup_result.backup.filename}"
        if backup_result.backup is not None
        else ""
    )

    return WipeAllResponse(
        status="wiped",
        deleted_counts=deleted_counts,
        remaining_counts=remaining_counts,
        total_deleted=total_deleted,
        backup=backup_result,
        preferences=prefs_read,
        message=f"Tüm veriler temizlendi ({total_deleted} kayıt silindi) ve varsayılan tercihler sıfırlandı.{backup_note}",
    )
