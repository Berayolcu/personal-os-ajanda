"""Local offline media storage service for book covers, vision boards, and personal assets."""

from __future__ import annotations

import mimetypes
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status

from app.core.config import settings
from app.schemas.media import MediaDeleteResponse, MediaUploadResponse

MAX_MEDIA_SIZE_BYTES = 8 * 1024 * 1024  # 8 MB
_READ_CHUNK_SIZE = 64 * 1024  # 64 KB

ALLOWED_CONTENT_TYPES: dict[str, str] = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
}

_SAFE_CATEGORY_RE = re.compile(r"[^a-z0-9_-]+")
_SAFE_FILENAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


def get_uploads_dir(override_dir: Optional[Path] = None) -> Path:
    """Return resolved uploads directory, creating it if missing."""
    target = override_dir.resolve() if override_dir is not None else settings.resolved_uploads_dir
    target.mkdir(parents=True, exist_ok=True)
    return target


def _sanitize_category(category: Optional[str]) -> str:
    """Normalize category slug for safe prefixing in stored filenames."""
    raw = (category or "media").strip().lower()
    cleaned = _SAFE_CATEGORY_RE.sub("_", raw).strip("_-")
    if not cleaned:
        return "media"
    return cleaned[:24]


def _matches_image_signature(content_type: str, data: bytes) -> bool:
    """Verify basic magic-byte signatures so disguised non-image files are rejected."""
    if content_type == "image/jpeg":
        return len(data) >= 3 and data.startswith(b"\xff\xd8\xff")
    if content_type == "image/png":
        return len(data) >= 8 and data.startswith(b"\x89PNG\r\n\x1a\n")
    if content_type == "image/gif":
        return len(data) >= 6 and (data.startswith(b"GIF87a") or data.startswith(b"GIF89a"))
    if content_type == "image/webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return False


def resolve_media_path(filename: str, uploads_dir: Optional[Path] = None) -> Path:
    """Safely resolve a media file inside UPLOADS_DIR with strict path-traversal protection."""
    if (
        not filename
        or ".." in filename
        or "/" in filename
        or "\\" in filename
        or "\x00" in filename
        or filename.startswith(".")
        or not _SAFE_FILENAME_RE.match(filename)
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Geçersiz dosya adı.",
        )

    base_dir = get_uploads_dir(uploads_dir)
    candidate = (base_dir / filename).resolve()

    try:
        if not candidate.is_relative_to(base_dir) or candidate.parent != base_dir:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Geçersiz dosya yolu.",
            )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Geçersiz dosya yolu.",
        ) from exc

    return candidate


async def save_uploaded_media(
    file: UploadFile,
    category: Optional[str] = "media",
    uploads_dir: Optional[Path] = None,
) -> MediaUploadResponse:
    """Validate and save an uploaded image into the local offline uploads directory."""
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    ext = ALLOWED_CONTENT_TYPES.get(content_type)
    if ext is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Desteklenmeyen dosya türü. Yalnızca JPEG, PNG, WEBP veya GIF "
                "görselleri yüklenebilir."
            ),
        )

    chunks: list[bytes] = []
    total_size = 0
    while True:
        chunk = await file.read(_READ_CHUNK_SIZE)
        if not chunk:
            break
        total_size += len(chunk)
        if total_size > MAX_MEDIA_SIZE_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Görsel boyutu en fazla 8 MB olabilir.",
            )
        chunks.append(chunk)

    data = b"".join(chunks)
    if total_size == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Boş dosya yüklenemez.",
        )

    if not _matches_image_signature(content_type, data):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dosya içeriği bildirilen görsel formatıyla eşleşmiyor.",
        )

    safe_category = _sanitize_category(category)
    date_stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    short_id = uuid4().hex[:8]
    filename = f"{safe_category}_{date_stamp}_{short_id}.{ext}"

    target_path = resolve_media_path(filename, uploads_dir=uploads_dir)
    target_path.write_bytes(data)

    api_prefix = settings.api_v1_prefix.rstrip("/")
    return MediaUploadResponse(
        filename=filename,
        url=f"{api_prefix}/media/{filename}",
        size_bytes=total_size,
        content_type=content_type,
    )


def get_media_file(
    filename: str,
    uploads_dir: Optional[Path] = None,
) -> tuple[Path, str]:
    """Locate a stored media file and infer its MIME type, raising 400/404 as needed."""
    file_path = resolve_media_path(filename, uploads_dir=uploads_dir)
    if not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Görsel bulunamadı.",
        )

    guessed_type, _ = mimetypes.guess_type(file_path.name)
    media_type = guessed_type or "application/octet-stream"
    return file_path, media_type


def delete_media_file(
    filename: str,
    uploads_dir: Optional[Path] = None,
) -> MediaDeleteResponse:
    """Delete a stored media file inside UPLOADS_DIR, raising 400/404 as needed."""
    file_path = resolve_media_path(filename, uploads_dir=uploads_dir)
    if not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Silinecek görsel bulunamadı.",
        )

    file_path.unlink()
    return MediaDeleteResponse(status="deleted", filename=filename)
