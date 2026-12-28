"""Automated WAL-safe SQLite daily backup service with 30-day retention (Faz 6)."""

from __future__ import annotations

import os
import re
import sqlite3
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

from app.core.config import PROJECT_ROOT, settings
from app.schemas import BackupFileItem, BackupListResponse, BackupRunResponse

DEFAULT_BACKUP_DIR = PROJECT_ROOT / "backups"
DEFAULT_RETENTION_DAYS = 30
_BACKUP_NAME_RE = re.compile(
    r"^personal_os_(\d{4}-\d{2}-\d{2})(?:_(\d{6}))?(?:_([a-z0-9_-]+))?\.db$"
)


def _format_size(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    kb = num_bytes / 1024
    if kb < 1024:
        return f"{kb:.1f} KB"
    mb = kb / 1024
    return f"{mb:.2f} MB"


def get_active_sqlite_path() -> Optional[Path]:
    """Resolve the active local SQLite file path from settings, or None if non-file/in-memory."""
    url = settings.resolved_database_url
    if not url.startswith("sqlite:///") or url.startswith("sqlite:///:memory:"):
        return None
    raw_path = url.removeprefix("sqlite:///")
    return Path(raw_path).resolve()


def resolve_sqlite_path_from_session(db: Any) -> Optional[Path]:
    """Resolve the SQLite file path bound to an active SQLAlchemy Session, or None for in-memory/non-SQLite."""
    try:
        bind = db.get_bind()
    except Exception:
        return get_active_sqlite_path()
    url = getattr(bind, "url", None)
    if url is None:
        return get_active_sqlite_path()
    driver = str(getattr(url, "drivername", "")).split("+")[0]
    if driver != "sqlite":
        return None
    database = getattr(url, "database", None)
    if not database or database == ":memory:":
        return None
    return Path(database).resolve()


def _parse_backup_item(file_path: Path) -> Optional[BackupFileItem]:
    match = _BACKUP_NAME_RE.match(file_path.name)
    if not match or not file_path.is_file():
        return None
    stat = file_path.stat()
    date_part = match.group(1)
    time_part = match.group(2)
    label_part = match.group(3)
    return BackupFileItem(
        filename=file_path.name,
        backup_date=date_part,
        size_bytes=stat.st_size,
        size_human=_format_size(stat.st_size),
        created_at=datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc),
        is_manual=bool(time_part or label_part),
        label=label_part,
    )


def _prune_old_backups(
    backup_dir: Path,
    retention_days: int = DEFAULT_RETENTION_DAYS,
    reference_date: Optional[date] = None,
    keep_filename: Optional[str] = None,
) -> int:
    """Remove `.db` backups older than `retention_days` days."""
    if not backup_dir.exists():
        return 0

    cutoff = (reference_date or date.today()) - timedelta(days=retention_days)
    pruned = 0

    for entry in backup_dir.glob("personal_os_*.db"):
        if keep_filename and entry.name == keep_filename:
            continue
        match = _BACKUP_NAME_RE.match(entry.name)
        if not match:
            continue
        try:
            file_day = date.fromisoformat(match.group(1))
        except ValueError:
            continue
        if file_day < cutoff:
            try:
                entry.unlink()
                pruned += 1
            except OSError:
                pass

    return pruned


def list_backups(
    backup_dir: Optional[Path] = None,
    retention_days: int = DEFAULT_RETENTION_DAYS,
) -> BackupListResponse:
    """List all existing daily and manual SQLite backup files sorted newest first."""
    resolved_dir = backup_dir or DEFAULT_BACKUP_DIR
    resolved_dir.mkdir(parents=True, exist_ok=True)
    items: list[BackupFileItem] = []

    for entry in resolved_dir.glob("personal_os_*.db"):
        parsed = _parse_backup_item(entry)
        if parsed is not None:
            items.append(parsed)

    items.sort(key=lambda item: (item.backup_date, item.created_at), reverse=True)
    total_size = sum(i.size_bytes for i in items)

    return BackupListResponse(
        backup_dir=str(resolved_dir),
        retention_days=retention_days,
        total_count=len(items),
        total_size_bytes=total_size,
        backups=items,
    )


def run_daily_backup(
    *,
    force: bool = False,
    label: Optional[str] = None,
    backup_dir: Optional[Path] = None,
    source_db_path: Optional[Path] = None,
    retention_days: int = DEFAULT_RETENTION_DAYS,
    reference_date: Optional[date] = None,
) -> BackupRunResponse:
    """Create a WAL-safe SQLite backup using sqlite3's online backup() API and prune old files.

    - When `force=False` (automatic daily startup run), creates `personal_os_YYYY-MM-DD.db`
      only if today's daily backup does not yet exist (idempotent).
    - When `force=True` (manual 'Şimdi Yedek Al'), creates today's daily file if missing,
      or creates a timestamped `personal_os_YYYY-MM-DD_HHMMSS.db` snapshot.
    - When `label` is set (e.g. `label="pre_wipe"`), always creates a dedicated snapshot
      named `personal_os_YYYY-MM-DD_HHMMSS_<label>.db` without overwriting daily backups.
    """
    src_path = source_db_path or get_active_sqlite_path()
    if src_path is None or not src_path.exists():
        return BackupRunResponse(
            status="skipped",
            backup=None,
            pruned_count=0,
            message="Aktif yerel SQLite dosyası bulunamadığı için yedekleme atlandı.",
        )

    resolved_dir = backup_dir or DEFAULT_BACKUP_DIR
    resolved_dir.mkdir(parents=True, exist_ok=True)
    today = reference_date or date.today()
    daily_target = resolved_dir / f"personal_os_{today.isoformat()}.db"
    clean_label = (
        re.sub(r"[^a-z0-9_-]+", "_", label.strip().lower()).strip("_")
        if label
        else None
    )

    if not clean_label and daily_target.exists() and daily_target.stat().st_size > 0 and not force:
        pruned = _prune_old_backups(
            resolved_dir,
            retention_days=retention_days,
            reference_date=today,
            keep_filename=daily_target.name,
        )
        existing_item = _parse_backup_item(daily_target)
        return BackupRunResponse(
            status="already_exists",
            backup=existing_item,
            pruned_count=pruned,
            message=f"Bugünün otomatik yedeği zaten mevcut: {daily_target.name}",
        )

    if clean_label:
        stamp = datetime.now().strftime("%H%M%S")
        candidate = resolved_dir / f"personal_os_{today.isoformat()}_{stamp}_{clean_label}.db"
        counter = 2
        while candidate.exists():
            candidate = (
                resolved_dir
                / f"personal_os_{today.isoformat()}_{stamp}_{clean_label}_{counter}.db"
            )
            counter += 1
        target_path = candidate
    elif daily_target.exists() and force:
        stamp = datetime.now().strftime("%H%M%S")
        target_path = resolved_dir / f"personal_os_{today.isoformat()}_{stamp}.db"
    else:
        target_path = daily_target

    tmp_path = target_path.with_suffix(".db.tmp")
    src_conn: Optional[sqlite3.Connection] = None
    dst_conn: Optional[sqlite3.Connection] = None

    try:
        src_conn = sqlite3.connect(str(src_path), timeout=15.0)
        dst_conn = sqlite3.connect(str(tmp_path), timeout=15.0)
        # SQLite online backup API — WAL modunda canlı veritabanını bozmadan tutarlı kopyalar
        src_conn.backup(dst_conn)
        dst_conn.commit()
    finally:
        if dst_conn is not None:
            dst_conn.close()
        if src_conn is not None:
            src_conn.close()

    os.replace(tmp_path, target_path)

    pruned = _prune_old_backups(
        resolved_dir,
        retention_days=retention_days,
        reference_date=today,
        keep_filename=target_path.name,
    )
    created_item = _parse_backup_item(target_path)

    return BackupRunResponse(
        status="created",
        backup=created_item,
        pruned_count=pruned,
        message=f"Güvenli SQLite yedeği alındı: {target_path.name}",
    )
