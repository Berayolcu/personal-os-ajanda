"""Local offline media upload, serving, and deletion API router (v3.0)."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, File, Form, Request, UploadFile
from fastapi.responses import FileResponse

from app.schemas.media import MediaDeleteResponse, MediaUploadResponse
from app.services import media_service

router = APIRouter(prefix="/media", tags=["Media — Local Offline Assets"])


@router.post(
    "/upload",
    response_model=MediaUploadResponse,
    summary="Yerel offline görsel yükle (JPEG, PNG, WEBP, GIF — maks. 8 MB)",
)
async def upload_media(
    request: Request,
    file: UploadFile = File(...),
    category: Optional[str] = Form(default=None),
) -> MediaUploadResponse:
    """Upload a local image asset for book covers, vision boards, or wishlist cards."""
    resolved_category = category or request.query_params.get("category") or "media"
    try:
        return await media_service.save_uploaded_media(file=file, category=resolved_category)
    finally:
        await file.close()


@router.get(
    "/{filename:path}",
    summary="Yüklenmiş yerel görseli güvenli biçimde servis et",
)
def serve_media(filename: str) -> FileResponse:
    """Serve an uploaded local image with path-traversal protection and cache headers."""
    file_path, media_type = media_service.get_media_file(filename)
    return FileResponse(
        path=file_path,
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.delete(
    "/{filename:path}",
    response_model=MediaDeleteResponse,
    summary="Yüklenmiş yerel görseli sil",
)
def delete_media(filename: str) -> MediaDeleteResponse:
    """Delete an uploaded local image strictly inside UPLOADS_DIR."""
    return media_service.delete_media_file(filename)
