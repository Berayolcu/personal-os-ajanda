"""Kişisel Kütüphane & Kültür Rafı iş mantığı servisi (v3.0)."""

from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.library import Book
from app.schemas.library import (
    BookCreate,
    BookProgressUpdate,
    BookResponse,
    BookUpdate,
    LibrarySummaryResponse,
)
from app.services import media_service
from app.services.search_service import fold_turkish_ascii, normalize_turkish

_VALID_STATUSES = {"reading", "want_to_read", "finished", "paused"}


def _clean_optional_text(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned if cleaned else None


def _extract_local_media_filename(cover_url: Optional[str]) -> Optional[str]:
    if not cover_url:
        return None
    prefix = f"{settings.api_v1_prefix.rstrip('/')}/media/"
    cleaned = cover_url.strip()
    if cleaned.startswith(prefix):
        filename = cleaned[len(prefix) :].split("?", 1)[0].strip()
        return filename or None
    return None


def _safe_delete_local_cover(cover_url: Optional[str]) -> None:
    filename = _extract_local_media_filename(cover_url)
    if not filename:
        return
    try:
        media_service.delete_media_file(filename)
    except HTTPException:
        # Dosya zaten yoksa veya geçersizse kitap işlemini engelleme
        pass


def _compute_progress_pct(book: Book) -> int:
    if book.total_pages > 0:
        return min(100, max(0, int(round((book.current_page / book.total_pages) * 100))))
    if book.status == "finished":
        return 100
    return 0


def _serialize_book(book: Book, just_finished: bool = False) -> BookResponse:
    return BookResponse(
        id=book.id,
        title=book.title,
        author=book.author,
        status=book.status,  # type: ignore[arg-type]
        total_pages=book.total_pages,
        current_page=book.current_page,
        rating=book.rating,
        cover_url=book.cover_url,
        spine_color=book.spine_color,
        category=book.category,
        favorite_quote=book.favorite_quote,
        notes=book.notes,
        started_at=book.started_at,
        finished_at=book.finished_at,
        created_at=book.created_at,
        updated_at=book.updated_at,
        progress_pct=_compute_progress_pct(book),
        just_finished=just_finished,
    )


def get_book_or_404(db: Session, book_id: int) -> Book:
    book = db.get(Book, book_id)
    if book is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kitap bulunamadı.",
        )
    return book


def list_books(
    db: Session,
    status_filter: Optional[str] = None,
    category: Optional[str] = None,
    search: Optional[str] = None,
) -> list[BookResponse]:
    """Kitapları durum, kategori ve Türkçe uyumlu başlık/yazar aramasıyla listele."""
    stmt = select(Book).order_by(Book.updated_at.desc(), Book.id.desc())
    if status_filter and status_filter.strip():
        clean_status = status_filter.strip().lower()
        if clean_status in _VALID_STATUSES:
            stmt = stmt.where(Book.status == clean_status)

    rows = list(db.execute(stmt).scalars())

    if category and category.strip():
        cat_norm = normalize_turkish(category)
        rows = [
            b
            for b in rows
            if b.category and normalize_turkish(b.category) == cat_norm
        ]

    if search and search.strip():
        q_tr = normalize_turkish(search)
        q_ascii = fold_turkish_ascii(q_tr)
        allow_ascii = not any(ch in set("ığüşöç") for ch in q_tr)

        filtered: list[Book] = []
        for book in rows:
            haystack_parts = (
                book.title,
                book.author or "",
                book.category or "",
                book.favorite_quote or "",
                book.notes or "",
            )
            matched = False
            for part in haystack_parts:
                part_norm = normalize_turkish(part)
                if q_tr in part_norm:
                    matched = True
                    break
                if allow_ascii and q_ascii in fold_turkish_ascii(part_norm):
                    matched = True
                    break
            if matched:
                filtered.append(book)
        rows = filtered

    return [_serialize_book(b) for b in rows]


def get_library_summary(db: Session) -> LibrarySummaryResponse:
    """Kütüphane özet metriklerini hesapla."""
    books = list(db.execute(select(Book)).scalars())
    current_year = date.today().year

    reading_count = 0
    want_to_read_count = 0
    finished_count = 0
    paused_count = 0
    finished_this_year = 0
    total_pages_read = 0
    quotes_count = 0

    for b in books:
        if b.status == "reading":
            reading_count += 1
        elif b.status == "want_to_read":
            want_to_read_count += 1
        elif b.status == "finished":
            finished_count += 1
        elif b.status == "paused":
            paused_count += 1

        if b.finished_at is not None and b.finished_at.year == current_year:
            finished_this_year += 1

        total_pages_read += max(0, int(b.current_page or 0))
        if b.favorite_quote and b.favorite_quote.strip():
            quotes_count += 1

    return LibrarySummaryResponse(
        total_books=len(books),
        reading_count=reading_count,
        want_to_read_count=want_to_read_count,
        finished_count=finished_count,
        paused_count=paused_count,
        finished_this_year=finished_this_year,
        total_pages_read=total_pages_read,
        quotes_count=quotes_count,
        current_year=current_year,
    )


def create_book(db: Session, payload: BookCreate) -> BookResponse:
    """Yeni kitap oluştur; durum bazlı tarih ve sayfa tutarlılığını otomatik sağla."""
    today = date.today()
    total_pages = max(0, int(payload.total_pages))
    current_page = max(0, int(payload.current_page))
    started_at = payload.started_at
    finished_at = payload.finished_at

    if payload.status == "reading" and started_at is None:
        started_at = today
    elif payload.status == "finished":
        if finished_at is None:
            finished_at = today
        if total_pages > 0:
            current_page = total_pages

    if total_pages > 0 and current_page > total_pages:
        current_page = total_pages

    book = Book(
        title=payload.title.strip(),
        author=_clean_optional_text(payload.author),
        status=payload.status,
        total_pages=total_pages,
        current_page=current_page,
        rating=payload.rating,
        cover_url=_clean_optional_text(payload.cover_url),
        spine_color=(payload.spine_color or "#8B5CF6").strip(),
        category=_clean_optional_text(payload.category),
        favorite_quote=_clean_optional_text(payload.favorite_quote),
        notes=_clean_optional_text(payload.notes),
        started_at=started_at,
        finished_at=finished_at,
    )
    db.add(book)
    db.commit()
    db.refresh(book)
    return _serialize_book(book)


def update_book(db: Session, book_id: int, payload: BookUpdate) -> BookResponse:
    """Kitap kaydını güncelle, kapak değiştiyse eski yerel kapağı temizle."""
    book = get_book_or_404(db, book_id)
    updates = payload.model_dump(exclude_unset=True)
    old_cover_url = book.cover_url
    prev_status = book.status
    today = date.today()

    for field in ("title", "author", "cover_url", "spine_color", "category", "favorite_quote", "notes"):
        if field in updates:
            val = updates[field]
            if field == "title" and isinstance(val, str):
                updates[field] = val.strip()
            elif field == "spine_color" and isinstance(val, str):
                updates[field] = val.strip() or "#8B5CF6"
            else:
                updates[field] = _clean_optional_text(val)

    for field, value in updates.items():
        setattr(book, field, value)

    if book.status == "reading" and book.started_at is None:
        book.started_at = today
    elif book.status == "finished":
        if book.finished_at is None:
            book.finished_at = today
        if book.total_pages > 0 and prev_status != "finished":
            book.current_page = book.total_pages
    elif prev_status == "finished" and "finished_at" not in updates:
        book.finished_at = None

    book.total_pages = max(0, int(book.total_pages))
    book.current_page = max(0, int(book.current_page))
    if book.total_pages > 0 and book.current_page > book.total_pages:
        book.current_page = book.total_pages

    db.commit()
    db.refresh(book)

    if "cover_url" in updates and old_cover_url and old_cover_url != book.cover_url:
        _safe_delete_local_cover(old_cover_url)

    return _serialize_book(book)


def update_book_progress(
    db: Session,
    book_id: int,
    payload: BookProgressUpdate,
) -> BookResponse:
    """Hızlı sayfa ilerletme; toplam sayfaya ulaşınca otomatik bitirme desteği."""
    if payload.current_page is None and payload.delta_pages is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="current_page veya delta_pages alanlarından biri gönderilmelidir.",
        )

    book = get_book_or_404(db, book_id)
    today = date.today()
    was_finished = book.status == "finished"

    if payload.current_page is not None:
        next_page = max(0, int(payload.current_page))
    else:
        next_page = max(0, int(book.current_page) + int(payload.delta_pages or 0))

    if book.total_pages > 0:
        next_page = min(book.total_pages, next_page)

    book.current_page = next_page

    if next_page > 0 and book.status in ("want_to_read", "paused"):
        book.status = "reading"
        if book.started_at is None:
            book.started_at = today

    just_finished = False
    if payload.auto_finish and book.total_pages > 0 and book.current_page >= book.total_pages:
        book.status = "finished"
        if book.started_at is None:
            book.started_at = today
        if book.finished_at is None:
            book.finished_at = today
        just_finished = not was_finished

    db.commit()
    db.refresh(book)
    return _serialize_book(book, just_finished=just_finished)


def delete_book(db: Session, book_id: int) -> None:
    """Kitabı sil ve yerel medya klasöründeki kapak görselini güvenle temizle."""
    book = get_book_or_404(db, book_id)
    cover_url = book.cover_url
    db.delete(book)
    db.commit()
    _safe_delete_local_cover(cover_url)
