"""Backup Export (JSON/CSV), Restore Import, and User Preferences API router (Modül 20)."""

from __future__ import annotations

import json
from datetime import date as DateType

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas import (
    BackupListResponse,
    BackupPayload,
    BackupRunResponse,
    ImportBackupRequest,
    ImportBackupResponse,
    UserPreferencesRead,
    UserPreferencesUpdate,
    WipeAllRequest,
    WipeAllResponse,
)
from app.services import backup_service, settings_service

router = APIRouter(prefix="/system", tags=["System — Backup, Export & Preferences"])


@router.get(
    "/preferences",
    response_model=UserPreferencesRead,
    summary="Kullanıcı tercihlerini getir",
)
def get_preferences(db: Session = Depends(get_db)) -> UserPreferencesRead:
    return settings_service.get_preferences(db)


@router.put(
    "/preferences",
    response_model=UserPreferencesRead,
    summary="Kullanıcı tercihlerini güncelle",
)
def update_preferences(
    payload: UserPreferencesUpdate,
    db: Session = Depends(get_db),
) -> UserPreferencesRead:
    return settings_service.update_preferences(db, payload)


@router.get(
    "/export",
    response_model=BackupPayload,
    summary="Tüm tabloları tam JSON yedeği olarak dışa aktar",
)
def export_backup(
    export_format: str = Query(default="json", alias="format"),
    download: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> Response:
    if export_format.lower() != "json":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tam yedekleme için yalnızca format=json desteklenir. CSV için /system/export/csv kullanın.",
        )

    backup = settings_service.export_full_json(db)
    content = json.dumps(backup.model_dump(mode="json"), ensure_ascii=False, indent=2)
    headers: dict[str, str] = {}
    if download:
        filename = f"personal-os-backup-{DateType.today().isoformat()}.json"
        headers["Content-Disposition"] = f'attachment; filename="{filename}"'
    return Response(content=content, media_type="application/json; charset=utf-8", headers=headers)


@router.get(
    "/export/bundle",
    summary="Veritabanı, 20 tablo JSON ve uploads/ fotoğraflarını içeren tam ZIP yedek paketi indir",
)
def export_full_bundle(
    db: Session = Depends(get_db),
) -> Response:
    zip_bytes = backup_service.build_full_backup_zip(db)
    filename = f"ResetOS_v3_Yedek_{DateType.today().isoformat()}.zip"
    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get(
    "/export/csv",
    summary="Seçili tabloyu Türkçe Excel uyumlu UTF-8 BOM CSV olarak indir",
)
def export_csv(
    table: str = Query(
        default="tasks",
        description="Tablo adı: tasks | workouts | study_sessions | mood_entries | journal_entries",
    ),
    db: Session = Depends(get_db),
) -> Response:
    filename, csv_text = settings_service.export_table_csv(db, table)
    return Response(
        content=csv_text.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post(
    "/import",
    response_model=ImportBackupResponse,
    summary="JSON yedeğini doğrulayıp veritabanına geri yükle",
)
def import_backup(
    payload: ImportBackupRequest,
    db: Session = Depends(get_db),
) -> ImportBackupResponse:
    return settings_service.import_full_json(db, payload)


@router.get(
    "/backups",
    response_model=BackupListResponse,
    summary="Otomatik günlük SQLite yedeklerini listele (son 30 gün)",
)
def list_daily_backups() -> BackupListResponse:
    return backup_service.list_backups()


@router.post(
    "/backups/now",
    response_model=BackupRunResponse,
    summary="Anlık güvenli SQLite yedeği al ve 30 günden eskileri temizle",
)
def run_backup_now() -> BackupRunResponse:
    return backup_service.run_daily_backup(force=True)


@router.post(
    "/wipe-all",
    response_model=WipeAllResponse,
    summary="Tüm 20 tablodaki verileri güvenlik onayıyla temizle ve varsayılan tercihlerle sıfırla",
)
def wipe_all_data(
    payload: WipeAllRequest,
    db: Session = Depends(get_db),
) -> WipeAllResponse:
    return settings_service.wipe_all_data(db, payload)
