"""Yıllık Vizyon Panosu iş mantığı servisi (v3.0)."""

from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.phase import Phase
from app.models.vision import VisionItem
from app.schemas.vision import (
    VisionItemCreate,
    VisionItemResponse,
    VisionItemUpdate,
    VisionReorderRequest,
    VisionSummaryResponse,
)
from app.services import media_service

_VALID_CATEGORIES = {"career", "health", "travel", "hobby", "personal", "academic"}


def _clean_optional_text(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned if cleaned else None


def _extract_local_media_filename(image_url: Optional[str]) -> Optional[str]:
    if not image_url:
        return None
    prefix = f"{settings.api_v1_prefix.rstrip('/')}/media/"
    cleaned = image_url.strip()
    if cleaned.startswith(prefix):
        filename = cleaned[len(prefix) :].split("?", 1)[0].strip()
        return filename or None
    return None


def _safe_delete_local_image(image_url: Optional[str]) -> None:
    filename = _extract_local_media_filename(image_url)
    if not filename:
        return
    try:
        media_service.delete_media_file(filename)
    except HTTPException:
        # Dosya zaten yoksa veya geçersizse vizyon işlemini engelleme
        pass


def _validate_phase_or_404(db: Session, phase_id: Optional[int]) -> Optional[Phase]:
    if phase_id is None:
        return None
    phase = db.get(Phase, phase_id)
    if phase is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bağlanmak istenen yaşam fazı bulunamadı.",
        )
    return phase


def _load_phase_name_map(db: Session, phase_ids: set[int]) -> dict[int, str]:
    if not phase_ids:
        return {}
    rows = db.execute(
        select(Phase.id, Phase.name).where(Phase.id.in_(phase_ids))
    ).all()
    return {int(pid): str(name) for pid, name in rows}


def _serialize_item(
    item: VisionItem,
    phase_name: Optional[str] = None,
) -> VisionItemResponse:
    return VisionItemResponse(
        id=item.id,
        title=item.title,
        affirmation=item.affirmation,
        category=item.category,  # type: ignore[arg-type]
        target_year=item.target_year,
        image_url=item.image_url,
        accent_color=item.accent_color,
        phase_id=item.phase_id,
        sort_order=item.sort_order,
        is_achieved=item.is_achieved,
        created_at=item.created_at,
        updated_at=item.updated_at,
        phase_name=phase_name,
    )


def get_item_or_404(db: Session, item_id: int) -> VisionItem:
    item = db.get(VisionItem, item_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vizyon kartı bulunamadı.",
        )
    return item


def list_vision_items(
    db: Session,
    year: Optional[int] = None,
    category: Optional[str] = None,
    achieved: Optional[bool] = None,
) -> list[VisionItemResponse]:
    """Vizyon kartlarını sort_order ASC, id DESC sırasıyla ve N+1 olmadan listele."""
    stmt = select(VisionItem)
    if year is not None:
        stmt = stmt.where(VisionItem.target_year == year)
    if category and category.strip():
        clean_cat = category.strip().lower()
        if clean_cat in _VALID_CATEGORIES:
            stmt = stmt.where(VisionItem.category == clean_cat)
    if achieved is not None:
        stmt = stmt.where(VisionItem.is_achieved.is_(achieved))

    stmt = stmt.order_by(VisionItem.sort_order.asc(), VisionItem.id.desc())
    rows = list(db.execute(stmt).scalars())

    phase_ids = {row.phase_id for row in rows if row.phase_id is not None}
    phase_map = _load_phase_name_map(db, phase_ids)

    return [
        _serialize_item(
            row,
            phase_name=phase_map.get(row.phase_id) if row.phase_id is not None else None,
        )
        for row in rows
    ]


def get_vision_summary(db: Session, year: int) -> VisionSummaryResponse:
    """Seçili yıl için toplam, gerçekleşen, ilerleme yüzdesi ve kategori dağılımını hesapla."""
    year_items = list(
        db.execute(
            select(VisionItem).where(VisionItem.target_year == year)
        ).scalars()
    )

    total_items = len(year_items)
    achieved_count = sum(1 for it in year_items if it.is_achieved)
    progress_pct = (
        min(100, int(round((achieved_count / total_items) * 100)))
        if total_items > 0
        else 0
    )

    by_category: dict[str, int] = {}
    for it in year_items:
        by_category[it.category] = by_category.get(it.category, 0) + 1

    db_years = set(
        int(y)
        for y in db.execute(select(VisionItem.target_year).distinct()).scalars()
        if y is not None
    )
    available_years = sorted(db_years | {date.today().year, year})

    return VisionSummaryResponse(
        year=year,
        total_items=total_items,
        achieved_count=achieved_count,
        progress_pct=progress_pct,
        available_years=available_years,
        by_category=by_category,
    )


def create_vision_item(
    db: Session,
    payload: VisionItemCreate,
) -> VisionItemResponse:
    """Yeni vizyon kartı ekle; sort_order verilmezse sona ekle."""
    phase = _validate_phase_or_404(db, payload.phase_id)

    if payload.sort_order is None:
        max_order = db.execute(
            select(func.max(VisionItem.sort_order)).where(
                VisionItem.target_year == payload.target_year
            )
        ).scalar_one()
        resolved_order = 0 if max_order is None else int(max_order) + 1
    else:
        resolved_order = int(payload.sort_order)

    item = VisionItem(
        title=payload.title.strip(),
        affirmation=_clean_optional_text(payload.affirmation),
        category=payload.category,
        target_year=int(payload.target_year),
        image_url=_clean_optional_text(payload.image_url),
        accent_color=(payload.accent_color or "#C9A25B").strip(),
        phase_id=phase.id if phase else None,
        sort_order=resolved_order,
        is_achieved=bool(payload.is_achieved),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _serialize_item(item, phase_name=phase.name if phase else None)


def update_vision_item(
    db: Session,
    item_id: int,
    payload: VisionItemUpdate,
) -> VisionItemResponse:
    """Vizyon kartını güncelle; yerel görsel değiştiyse eskisini güvenli şekilde sil."""
    item = get_item_or_404(db, item_id)
    updates = payload.model_dump(exclude_unset=True)
    old_image_url = item.image_url

    if "phase_id" in updates:
        _validate_phase_or_404(db, updates["phase_id"])

    for field in ("title", "affirmation", "image_url", "accent_color"):
        if field in updates:
            val = updates[field]
            if field == "title" and isinstance(val, str):
                updates[field] = val.strip()
            elif field == "accent_color" and isinstance(val, str):
                updates[field] = val.strip() or "#C9A25B"
            else:
                updates[field] = _clean_optional_text(val)

    for field, value in updates.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)

    if "image_url" in updates and old_image_url and old_image_url != item.image_url:
        _safe_delete_local_image(old_image_url)

    phase_name: Optional[str] = None
    if item.phase_id is not None:
        phase_row = db.get(Phase, item.phase_id)
        phase_name = phase_row.name if phase_row else None

    return _serialize_item(item, phase_name=phase_name)


def toggle_vision_item(db: Session, item_id: int) -> VisionItemResponse:
    """Vizyon kartının gerçekleşti (is_achieved) durumunu tek tıkla aç/kapa."""
    item = get_item_or_404(db, item_id)
    item.is_achieved = not item.is_achieved
    db.commit()
    db.refresh(item)

    phase_name: Optional[str] = None
    if item.phase_id is not None:
        phase_row = db.get(Phase, item.phase_id)
        phase_name = phase_row.name if phase_row else None

    return _serialize_item(item, phase_name=phase_name)


def reorder_vision_items(
    db: Session,
    payload: VisionReorderRequest,
) -> list[VisionItemResponse]:
    """Sürükle-bırak kart sırasını tek işlemde sort_order = 0, 1, 2... olarak güncelle."""
    ordered_ids = [int(i) for i in dict.fromkeys(payload.ordered_ids)]
    if not ordered_ids:
        return []

    rows = list(
        db.execute(
            select(VisionItem).where(VisionItem.id.in_(ordered_ids))
        ).scalars()
    )
    by_id = {row.id: row for row in rows}

    reordered_rows: list[VisionItem] = []
    for idx, item_id in enumerate(ordered_ids):
        row = by_id.get(item_id)
        if row is not None:
            row.sort_order = idx
            reordered_rows.append(row)

    db.commit()
    for row in reordered_rows:
        db.refresh(row)

    phase_ids = {r.phase_id for r in reordered_rows if r.phase_id is not None}
    phase_map = _load_phase_name_map(db, phase_ids)
    return [
        _serialize_item(
            r,
            phase_name=phase_map.get(r.phase_id) if r.phase_id is not None else None,
        )
        for r in reordered_rows
    ]


def delete_vision_item(db: Session, item_id: int) -> None:
    """Vizyon kartını sil ve ilişkili yerel görseli diskten güvenli biçimde temizle."""
    item = get_item_or_404(db, item_id)
    image_url = item.image_url
    db.delete(item)
    db.commit()
    _safe_delete_local_image(image_url)
