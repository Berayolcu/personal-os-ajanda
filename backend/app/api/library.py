"""Kişisel Kütüphane & Kültür Rafı REST API router'ı (v3.0)."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.library import (
    BookCreate,
    BookProgressUpdate,
    BookResponse,
    BookUpdate,
    LibrarySummaryResponse,
)
from app.services import library_service

router = APIRouter(prefix="/library", tags=["Library — Personal Bookshelf"])


@router.get(
    "/books",
    response_model=list[BookResponse],
    summary="Kitapları filtrele ve listele",
)
def list_books(
    book_status: Optional[str] = Query(default=None, alias="status"),
    category: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> list[BookResponse]:
    return library_service.list_books(
        db,
        status_filter=book_status,
        category=category,
        search=search,
    )


@router.get(
    "/summary",
    response_model=LibrarySummaryResponse,
    summary="Kütüphane özet istatistiklerini getir",
)
def get_library_summary(db: Session = Depends(get_db)) -> LibrarySummaryResponse:
    return library_service.get_library_summary(db)


@router.post(
    "/books",
    response_model=BookResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Kütüphaneye yeni kitap ekle",
)
def create_book(
    payload: BookCreate,
    db: Session = Depends(get_db),
) -> BookResponse:
    return library_service.create_book(db, payload)


@router.put(
    "/books/{book_id}",
    response_model=BookResponse,
    summary="Kitap bilgilerini güncelle",
)
def update_book(
    book_id: int,
    payload: BookUpdate,
    db: Session = Depends(get_db),
) -> BookResponse:
    return library_service.update_book(db, book_id, payload)


@router.patch(
    "/books/{book_id}/progress",
    response_model=BookResponse,
    summary="Kitap okuma sayfasını hızlıca ilerlet (+delta veya mevcut sayfa)",
)
def update_book_progress(
    book_id: int,
    payload: BookProgressUpdate,
    db: Session = Depends(get_db),
) -> BookResponse:
    return library_service.update_book_progress(db, book_id, payload)


@router.delete(
    "/books/{book_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Kitabı ve ilişkili yerel kapak görselini sil",
)
def delete_book(
    book_id: int,
    db: Session = Depends(get_db),
) -> Response:
    library_service.delete_book(db, book_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
