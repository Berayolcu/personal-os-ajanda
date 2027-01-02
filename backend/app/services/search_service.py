"""Turkish-aware unified global search service across all Personal OS tables (v3.0)."""

from __future__ import annotations

import unicodedata
from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    Book,
    BudgetEntry,
    Course,
    ExamTopic,
    Habit,
    JournalEntry,
    Phase,
    SocialEvent,
    Task,
    VisionItem,
    WishlistItem,
    WorkoutLog,
)
from app.schemas.search import GlobalSearchItem, GlobalSearchResponse

# Türkçe büyük/küçük harf dönüşümü (İ -> i, I -> ı)
_TR_LOWER_MAP = str.maketrans(
    {
        "İ": "i",
        "I": "ı",
        "Ğ": "ğ",
        "Ü": "ü",
        "Ş": "ş",
        "Ö": "ö",
        "Ç": "ç",
    }
)

# Diyakritiksiz (ASCII) yedek eşleştirme tablosu (örn. "gunluk" -> "günlük")
_TR_ASCII_FOLD_MAP = str.maketrans(
    {
        "ı": "i",
        "ğ": "g",
        "ü": "u",
        "ş": "s",
        "ö": "o",
        "ç": "c",
    }
)

_TURKISH_DIACRITIC_CHARS = set("ığüşöç")


def normalize_turkish(text: Optional[str]) -> str:
    """Normalize Unicode NFC and lowercase using Turkish i/İ and ı/I rules."""
    if not text:
        return ""
    nfc = unicodedata.normalize("NFC", text)
    return nfc.translate(_TR_LOWER_MAP).casefold().strip()


def fold_turkish_ascii(normalized_text: str) -> str:
    """Fold Turkish diacritics to ASCII for forgiving fallback matching."""
    return normalized_text.translate(_TR_ASCII_FOLD_MAP)


def _format_date(value: Optional[date | datetime]) -> Optional[str]:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date().isoformat()
    return value.isoformat()


def _truncate(text: Optional[str], limit: int = 110) -> Optional[str]:
    if not text:
        return None
    cleaned = " ".join(text.split())
    if not cleaned:
        return None
    if len(cleaned) <= limit:
        return cleaned
    return f"{cleaned[: limit - 1].rstrip()}…"


def _safe_sort_ts(dt: Optional[datetime]) -> float:
    if dt is None:
        return 0.0
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.timestamp()


def _compute_match_score(
    query_tr: str,
    query_ascii: str,
    allow_ascii_fallback: bool,
    primary_text: str,
    secondary_fields: tuple[Optional[str], ...],
) -> int:
    """Score relevance of a record against a normalized Turkish query (0 = no match)."""
    primary_norm = normalize_turkish(primary_text)
    if primary_norm == query_tr:
        return 120
    if primary_norm.startswith(query_tr):
        return 100
    if query_tr in primary_norm:
        return 80

    for field in secondary_fields:
        if not field:
            continue
        field_norm = normalize_turkish(field)
        if query_tr in field_norm:
            return 55

    # Sorguda Türkçe özel harf yoksa ("gunluk", "but" gibi) yumuşak ASCII eşleşmesi yap
    if allow_ascii_fallback:
        primary_folded = fold_turkish_ascii(primary_norm)
        if primary_folded == query_ascii:
            return 72
        if primary_folded.startswith(query_ascii):
            return 64
        if query_ascii in primary_folded:
            return 48

        for field in secondary_fields:
            if not field:
                continue
            if query_ascii in fold_turkish_ascii(normalize_turkish(field)):
                return 32

    return 0


def _collect_searchable_records(
    db: Session,
) -> list[tuple[GlobalSearchItem, tuple[Optional[str], ...], float]]:
    """Collect candidate records across all 12 searchable Personal OS tables."""
    records: list[tuple[GlobalSearchItem, tuple[Optional[str], ...], float]] = []

    # 1. Fazlar (phases)
    for row in db.execute(select(Phase)).scalars():
        item = GlobalSearchItem(
            id=row.id,
            type="phase",
            type_label="Faz",
            title=row.name,
            subtitle=_truncate(row.description or f"Kod: {row.code}"),
            route="/phases",
            date=_format_date(row.start_date),
        )
        records.append((item, (row.code, row.description, row.slug), _safe_sort_ts(row.updated_at)))

    # 2. Görevler (tasks)
    for row in db.execute(select(Task)).scalars():
        item = GlobalSearchItem(
            id=row.id,
            type="task",
            type_label="Görev",
            title=row.title,
            subtitle=_truncate(row.description or f"Alan: {row.category} · Öncelik: {row.priority}"),
            route="/agenda",
            date=_format_date(row.due_date),
        )
        records.append((item, (row.description, row.category, row.time_block), _safe_sort_ts(row.updated_at)))

    # 3. Dersler (courses)
    course_names: dict[int, str] = {}
    for row in db.execute(select(Course)).scalars():
        course_names[row.id] = f"{row.code} — {row.name}"
        item = GlobalSearchItem(
            id=row.id,
            type="course",
            type_label="Ders",
            title=f"{row.code} · {row.name}",
            subtitle=_truncate(row.notes or row.term),
            route="/academic",
            date=None,
        )
        records.append(
            (item, (row.code, row.name, row.term, row.instructor, row.notes), _safe_sort_ts(row.updated_at))
        )

    # 4. Ders Konuları (exam_topics)
    for row in db.execute(select(ExamTopic)).scalars():
        course_label = course_names.get(row.course_id)
        item = GlobalSearchItem(
            id=row.id,
            type="exam_topic",
            type_label="Ders Konusu",
            title=row.title,
            subtitle=_truncate(row.notes or course_label),
            route="/academic",
            date=None,
        )
        records.append((item, (row.notes, course_label), _safe_sort_ts(row.updated_at)))

    # 5. Alışkanlıklar (habits)
    for row in db.execute(select(Habit)).scalars():
        subtitle_parts = [f"Kategori: {row.category}", f"Sıklık: {row.frequency}"]
        if row.unit:
            subtitle_parts.append(f"Hedef: {row.target_count} {row.unit}")
        item = GlobalSearchItem(
            id=row.id,
            type="habit",
            type_label="Alışkanlık",
            title=row.title,
            subtitle=_truncate(" · ".join(subtitle_parts)),
            route="/habits",
            date=None,
        )
        records.append((item, (row.category, row.frequency, row.unit), _safe_sort_ts(row.updated_at)))

    # 6. Antrenmanlar (workout_logs)
    for row in db.execute(select(WorkoutLog)).scalars():
        item = GlobalSearchItem(
            id=row.id,
            type="workout",
            type_label="Antrenman",
            title=row.title,
            subtitle=_truncate(row.notes or f"{row.duration_minutes} dk · {row.workout_type}"),
            route="/workouts",
            date=_format_date(row.scheduled_date or row.log_date),
        )
        records.append((item, (row.notes, row.workout_type, row.exercises_json), _safe_sort_ts(row.updated_at)))

    # 7. Sosyal & Hobi (social_events)
    for row in db.execute(select(SocialEvent)).scalars():
        item = GlobalSearchItem(
            id=row.id,
            type="social_event",
            type_label="Sosyal & Hobi",
            title=row.title,
            subtitle=_truncate(row.notes or f"Kategori: {row.category}"),
            route="/social",
            date=_format_date(row.event_date),
        )
        records.append((item, (row.notes, row.category), _safe_sort_ts(row.updated_at)))

    # 8. Günlük Yazıları (journal_entries)
    for row in db.execute(select(JournalEntry)).scalars():
        title = (row.title or "").strip() or _truncate(row.content, 60) or "Günlük Kaydı"
        item = GlobalSearchItem(
            id=row.id,
            type="journal",
            type_label="Günlük",
            title=title,
            subtitle=_truncate(row.content or row.win_of_day),
            route="/journal",
            date=_format_date(row.entry_date),
        )
        records.append(
            (
                item,
                (row.content, row.gratitude_items, row.win_of_day, row.tomorrow_intention, row.entry_type),
                _safe_sort_ts(row.updated_at),
            )
        )

    # 9. Kütüphane (books)
    for row in db.execute(select(Book)).scalars():
        subtitle_parts = [p for p in (row.author, row.category, row.notes) if p]
        item = GlobalSearchItem(
            id=row.id,
            type="book",
            type_label="Kütüphane",
            title=row.title,
            subtitle=_truncate(" · ".join(subtitle_parts)) if subtitle_parts else None,
            route="/library",
            date=_format_date(row.finished_at or row.started_at),
        )
        records.append(
            (item, (row.author, row.category, row.favorite_quote, row.notes), _safe_sort_ts(row.updated_at))
        )

    # 10. Vizyon Panosu (vision_items)
    for row in db.execute(select(VisionItem)).scalars():
        item = GlobalSearchItem(
            id=row.id,
            type="vision",
            type_label="Vizyon",
            title=row.title,
            subtitle=_truncate(row.affirmation or f"{row.target_year} · {row.category}"),
            route="/vision",
            date=str(row.target_year),
        )
        records.append((item, (row.affirmation, row.category, str(row.target_year)), _safe_sort_ts(row.updated_at)))

    # 11. Bütçe Kayıtları (budget_entries)
    for row in db.execute(select(BudgetEntry)).scalars():
        amount_str = f"{row.amount:,.2f} {row.currency}".replace(",", " ")
        item = GlobalSearchItem(
            id=row.id,
            type="budget",
            type_label="Bütçe",
            title=row.title,
            subtitle=_truncate(row.notes or f"{row.category} · {amount_str}"),
            route="/finance",
            date=_format_date(row.entry_date),
        )
        records.append((item, (row.category, row.entry_type, row.notes), _safe_sort_ts(row.updated_at)))

    # 12. İstek Listesi (wishlist_items)
    for row in db.execute(select(WishlistItem)).scalars():
        price_str = (
            f"{row.estimated_price:,.0f} {row.currency}".replace(",", " ")
            if row.estimated_price is not None
            else None
        )
        fallback_sub = " · ".join(p for p in (row.category, price_str) if p)
        item = GlobalSearchItem(
            id=row.id,
            type="wishlist",
            type_label="İstek",
            title=row.title,
            subtitle=_truncate(row.notes or fallback_sub),
            route="/finance",
            date=None,
        )
        records.append((item, (row.category, row.priority, row.notes), _safe_sort_ts(row.updated_at)))

    return records


def search_everything(
    db: Session,
    query: str = "",
    limit: int = 20,
) -> GlobalSearchResponse:
    """Search across all Personal OS domains with Turkish-aware case folding."""
    cleaned_query = query.strip()
    safe_limit = max(1, min(limit, 50))
    candidates = _collect_searchable_records(db)

    if not cleaned_query:
        # Boş sorguda en son güncellenen en fazla 5 öğeyi döndür
        recent = sorted(candidates, key=lambda entry: entry[2], reverse=True)
        top_recent = [entry[0] for entry in recent[: min(safe_limit, 5)]]
        return GlobalSearchResponse(
            query="",
            total=len(top_recent),
            results=top_recent,
        )

    query_tr = normalize_turkish(cleaned_query)
    query_ascii = fold_turkish_ascii(query_tr)
    allow_ascii_fallback = not any(ch in _TURKISH_DIACRITIC_CHARS for ch in query_tr)

    scored: list[tuple[int, float, GlobalSearchItem]] = []
    for item, secondary_fields, updated_ts in candidates:
        score = _compute_match_score(
            query_tr=query_tr,
            query_ascii=query_ascii,
            allow_ascii_fallback=allow_ascii_fallback,
            primary_text=item.title,
            secondary_fields=secondary_fields,
        )
        if score > 0:
            scored.append((score, updated_ts, item))

    scored.sort(key=lambda entry: (entry[0], entry[1]), reverse=True)
    matched_items = [entry[2] for entry in scored[:safe_limit]]
    return GlobalSearchResponse(
        query=cleaned_query,
        total=len(scored),
        results=matched_items,
    )
