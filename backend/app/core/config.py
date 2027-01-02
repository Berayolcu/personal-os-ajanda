"""Application settings loaded from environment variables and defaults."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Optional

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent
UPLOADS_DIR = (PROJECT_ROOT / "uploads").resolve()


class Settings(BaseSettings):
    """Typed application settings for Personal OS backend."""

    model_config = SettingsConfigDict(
        env_file=(PROJECT_ROOT / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = Field(default="Personal OS")
    app_version: str = Field(default="3.0.0")
    environment: str = Field(default="development")
    debug: bool = Field(default=True)

    api_host: str = Field(default="127.0.0.1")
    api_port: int = Field(default=8000)
    api_v1_prefix: str = Field(default="/api/v1")

    database_url: str = Field(default="sqlite:///./data/personal_os.db")
    uploads_dir: Optional[str] = Field(default=None)
    cors_origins: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173"
    )

    @property
    def resolved_uploads_dir(self) -> Path:
        """Resolve local offline media uploads directory and ensure it exists."""
        if self.uploads_dir and self.uploads_dir.strip():
            raw = Path(self.uploads_dir.strip())
            resolved = raw.resolve() if raw.is_absolute() else (PROJECT_ROOT / raw).resolve()
        else:
            resolved = UPLOADS_DIR
        resolved.mkdir(parents=True, exist_ok=True)
        return resolved

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins cleanly."""
        return [
            origin.strip()
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]

    @property
    def resolved_database_url(self) -> str:
        """Resolve relative SQLite paths consistently against the backend directory."""
        url = self.database_url.strip()
        if url.startswith("sqlite:///./"):
            relative_path = url.removeprefix("sqlite:///./")
            absolute_db = (BACKEND_DIR / relative_path).resolve()
            absolute_db.parent.mkdir(parents=True, exist_ok=True)
            return f"sqlite:///{absolute_db.as_posix()}"
        if url.startswith("sqlite:///") and not url.startswith("sqlite:///:memory:"):
            raw_path = Path(url.removeprefix("sqlite:///"))
            if not raw_path.is_absolute():
                absolute_db = (BACKEND_DIR / raw_path).resolve()
                absolute_db.parent.mkdir(parents=True, exist_ok=True)
                return f"sqlite:///{absolute_db.as_posix()}"
            raw_path.parent.mkdir(parents=True, exist_ok=True)
        return url


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()


settings = get_settings()
