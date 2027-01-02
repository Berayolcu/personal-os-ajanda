"""SQLAlchemy engine, declarative base, mixins, and session dependency."""

from __future__ import annotations

from collections.abc import Generator
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import DateTime, create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from app.core.config import settings


def utc_now() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    """Base declarative class for all Personal OS ORM models."""


class TimestampMixin:
    """Reusable created_at / updated_at timestamp columns."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )


database_url = settings.resolved_database_url
is_sqlite = database_url.startswith("sqlite")

engine = create_engine(
    database_url,
    connect_args={"check_same_thread": False} if is_sqlite else {},
    echo=False,
    future=True,
    pool_pre_ping=True,
)

if is_sqlite:

    @event.listens_for(engine, "connect")
    def _configure_sqlite_pragmas(dbapi_connection: Any, _connection_record: Any) -> None:
        """Enable relational foreign keys and WAL mode for reliable local SQLite usage."""
        cursor = dbapi_connection.cursor()
        try:
            cursor.execute("PRAGMA foreign_keys=ON;")
            cursor.execute("PRAGMA journal_mode=WAL;")
            cursor.execute("PRAGMA synchronous=NORMAL;")
        finally:
            cursor.close()


SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
    class_=Session,
)


def get_db() -> Generator[Session, None, None]:
    """Yield a scoped SQLAlchemy session for FastAPI route dependencies."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _ensure_sqlite_additive_columns(target_engine: Any = None) -> None:
    """Add Phase 2, Phase 3 & v3.0 columns safely if upgrading an existing local SQLite database."""
    active_engine = target_engine or engine
    if active_engine.dialect.name != "sqlite":
        return

    additive_columns: dict[str, list[tuple[str, str]]] = {
        "tasks": [
            ("time_block", "VARCHAR(20) NOT NULL DEFAULT 'anytime'"),
            ("sort_order", "INTEGER NOT NULL DEFAULT 0"),
        ],
        "habits": [
            ("icon", "VARCHAR(32) NOT NULL DEFAULT 'sparkles'"),
        ],
        "workout_logs": [
            ("scheduled_date", "DATE"),
            ("plan_day", "VARCHAR(16)"),
            ("template_key", "VARCHAR(32)"),
            ("is_completed", "BOOLEAN NOT NULL DEFAULT 0"),
        ],
        "nutrition_logs": [
            ("protein_focus", "BOOLEAN NOT NULL DEFAULT 0"),
            ("veggie_focus", "BOOLEAN NOT NULL DEFAULT 0"),
        ],
        "daily_biometrics": [
            ("sleep_time", "VARCHAR(8)"),
            ("energy_level", "INTEGER"),
        ],
        "mood_entries": [
            ("mood_tag", "VARCHAR(64)"),
            ("good_thing_note", "TEXT"),
        ],
        "user_preferences": [
            ("theme_palette", "VARCHAR(32) NOT NULL DEFAULT 'velvet_plum'"),
            ("sound_effects_enabled", "BOOLEAN NOT NULL DEFAULT 0"),
        ],
    }

    inspector = inspect(active_engine)
    existing_tables = set(inspector.get_table_names())

    with active_engine.begin() as conn:
        for table_name, columns in additive_columns.items():
            if table_name not in existing_tables:
                continue
            existing_cols = {col["name"] for col in inspector.get_columns(table_name)}
            for col_name, col_ddl in columns:
                if col_name not in existing_cols:
                    conn.execute(
                        text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_ddl}")
                    )


def init_db(target_engine: Any = None) -> list[str]:
    """Import all ORM models and create missing database tables idempotently.

    Never auto-seeds sample records: an empty database stays clean so users
    can build their own personal setup from scratch.
    """
    # Tüm model sınıflarının Base.metadata'ya kaydolduğundan emin ol
    import app.models  # noqa: F401

    active_engine = target_engine or engine
    Base.metadata.create_all(bind=active_engine)
    _ensure_sqlite_additive_columns(target_engine=active_engine)
    return sorted(Base.metadata.tables.keys())
