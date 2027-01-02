"""Kişisel Bütçe, Abonelikler ve Görselli İstek Listesi iş mantığı servisi (v3.0)."""

from __future__ import annotations

import calendar
from datetime import date
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.finance import BudgetEntry, WishlistItem
from app.schemas.finance import (
    BudgetEntryCreate,
    BudgetEntryResponse,
    BudgetEntryUpdate,
    CashflowMonthPoint,
    CategorySpendItem,
    FinanceSummaryResponse,
    WishlistItemCreate,
    WishlistItemResponse,
    WishlistItemUpdate,
    WishlistListResponse,
    WishlistSummaryResponse,
)
from app.services import media_service
from app.services.search_service import normalize_turkish

_TR_MONTH_NAMES = (
    "Ocak",
    "Şubat",
    "Mart",
    "Nisan",
    "Mayıs",
    "Haziran",
    "Temmuz",
    "Ağustos",
    "Eylül",
    "Ekim",
    "Kasım",
    "Aralık",
)

_TR_MONTH_SHORT = (
    "Oca",
    "Şub",
    "Mar",
    "Nis",
    "May",
    "Haz",
    "Tem",
    "Ağu",
    "Eyl",
    "Eki",
    "Kas",
    "Ara",
)

_VALID_ENTRY_TYPES = {"income", "expense", "saving", "subscription"}
_VALID_PRIORITIES = {"low", "medium", "high"}
_PRIORITY_RANK = {"high": 0, "medium": 1, "low": 2}


def _clean_optional_text(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned if cleaned else None


def _resolve_year_month(
    year: Optional[int],
    month: Optional[int],
) -> tuple[int, int]:
    today = date.today()
    resolved_year = year if year is not None else today.year
    resolved_month = month if month is not None else today.month
    if resolved_month < 1 or resolved_month > 12:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ay değeri 1 ile 12 arasında olmalıdır.",
        )
    return resolved_year, resolved_month


def _shift_year_month(year: int, month: int, delta_months: int) -> tuple[int, int]:
    """Verilen yıl/ay değerini ay cinsinden ileri veya geri kaydır."""
    total_index = (year * 12 + (month - 1)) + delta_months
    shifted_year, shifted_month_zero = divmod(total_index, 12)
    return shifted_year, shifted_month_zero + 1


def _month_bounds(year: int, month: int) -> tuple[date, date]:
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last_day)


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
        # Dosya zaten yoksa veya geçersizse finans/istek işlemini engelleme
        pass


def _serialize_entry(entry: BudgetEntry) -> BudgetEntryResponse:
    return BudgetEntryResponse.model_validate(entry)


def _serialize_wishlist_item(item: WishlistItem) -> WishlistItemResponse:
    return WishlistItemResponse.model_validate(item)


# ---------------------------------------------------------------------------
# Budget Entries CRUD & Summary
# ---------------------------------------------------------------------------
def get_entry_or_404(db: Session, entry_id: int) -> BudgetEntry:
    entry = db.get(BudgetEntry, entry_id)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bütçe kaydı bulunamadı.",
        )
    return entry


def list_budget_entries(
    db: Session,
    year: Optional[int] = None,
    month: Optional[int] = None,
    entry_type: Optional[str] = None,
    category: Optional[str] = None,
) -> list[BudgetEntryResponse]:
    """Seçili aydaki finans hareketlerini entry_date DESC, id DESC sırasıyla listele."""
    resolved_year, resolved_month = _resolve_year_month(year, month)
    start_date, end_date = _month_bounds(resolved_year, resolved_month)

    stmt = select(BudgetEntry).where(
        BudgetEntry.entry_date >= start_date,
        BudgetEntry.entry_date <= end_date,
    )

    if entry_type and entry_type.strip():
        clean_type = entry_type.strip().lower()
        if clean_type in _VALID_ENTRY_TYPES:
            stmt = stmt.where(BudgetEntry.entry_type == clean_type)

    stmt = stmt.order_by(BudgetEntry.entry_date.desc(), BudgetEntry.id.desc())
    rows = list(db.execute(stmt).scalars())

    if category and category.strip():
        target_cat = normalize_turkish(category)
        rows = [row for row in rows if normalize_turkish(row.category) == target_cat]

    return [_serialize_entry(row) for row in rows]


def get_finance_summary(
    db: Session,
    year: Optional[int] = None,
    month: Optional[int] = None,
) -> FinanceSummaryResponse:
    """Seçili ayın gelir/gider/birikim/abonelik özeti, kategori dağılımı ve 6 aylık nakit akışı."""
    resolved_year, resolved_month = _resolve_year_month(year, month)
    month_label = f"{_TR_MONTH_NAMES[resolved_month - 1]} {resolved_year}"

    # 6 aylık kronolojik pencere (seçili ay dahil geriye doğru 6 ay)
    window_months = [
        _shift_year_month(resolved_year, resolved_month, offset)
        for offset in range(-5, 1)
    ]
    window_start, _ = _month_bounds(window_months[0][0], window_months[0][1])
    _, window_end = _month_bounds(resolved_year, resolved_month)

    # Tek sorguyla 6 aylık tüm hareketleri çek (N+1 önlenir)
    window_rows = list(
        db.execute(
            select(BudgetEntry).where(
                BudgetEntry.entry_date >= window_start,
                BudgetEntry.entry_date <= window_end,
            )
        ).scalars()
    )

    monthly_buckets: dict[tuple[int, int], dict[str, float]] = {
        ym: {"income": 0.0, "outflow": 0.0, "saving": 0.0}
        for ym in window_months
    }

    selected_month_rows: list[BudgetEntry] = []
    for row in window_rows:
        ym = (row.entry_date.year, row.entry_date.month)
        bucket = monthly_buckets.get(ym)
        if bucket is not None:
            if row.entry_type == "income":
                bucket["income"] += row.amount
            elif row.entry_type in ("expense", "subscription"):
                bucket["outflow"] += row.amount
            elif row.entry_type == "saving":
                bucket["saving"] += row.amount
        if ym == (resolved_year, resolved_month):
            selected_month_rows.append(row)

    total_income = round(
        sum(r.amount for r in selected_month_rows if r.entry_type == "income"), 2
    )
    total_expense = round(
        sum(r.amount for r in selected_month_rows if r.entry_type == "expense"), 2
    )
    total_saving = round(
        sum(r.amount for r in selected_month_rows if r.entry_type == "saving"), 2
    )
    total_subscription = round(
        sum(r.amount for r in selected_month_rows if r.entry_type == "subscription"), 2
    )

    net_balance = round(
        total_income - (total_expense + total_subscription + total_saving), 2
    )
    savings_rate_pct = (
        min(100, max(0, int(round((total_saving / total_income) * 100))))
        if total_income > 0
        else 0
    )

    # Harcama + aboneliklerin kategori bazlı dağılımı (büyükten küçüğe)
    cat_agg: dict[str, list[float | int]] = {}
    for row in selected_month_rows:
        if row.entry_type not in ("expense", "subscription"):
            continue
        cat_label = row.category.strip() or "Diğer"
        if cat_label not in cat_agg:
            cat_agg[cat_label] = [0.0, 0]
        cat_agg[cat_label][0] = float(cat_agg[cat_label][0]) + row.amount
        cat_agg[cat_label][1] = int(cat_agg[cat_label][1]) + 1

    total_outflow_selected = sum(float(vals[0]) for vals in cat_agg.values())
    category_breakdown = [
        CategorySpendItem(
            category=cat_name,
            amount=round(float(vals[0]), 2),
            percentage=(
                round((float(vals[0]) / total_outflow_selected) * 100.0, 1)
                if total_outflow_selected > 0
                else 0.0
            ),
            count=int(vals[1]),
        )
        for cat_name, vals in sorted(
            cat_agg.items(),
            key=lambda kv: (-float(kv[1][0]), kv[0]),
        )
    ]

    trend_6m = [
        CashflowMonthPoint(
            year=y,
            month=m,
            label=_TR_MONTH_SHORT[m - 1],
            income=round(monthly_buckets[(y, m)]["income"], 2),
            outflow=round(monthly_buckets[(y, m)]["outflow"], 2),
            saving=round(monthly_buckets[(y, m)]["saving"], 2),
        )
        for y, m in window_months
    ]

    # Tüm tekrarlayan / abonelik kayıtları (billing_day ASC, NULL en sonda)
    sub_rows = list(
        db.execute(
            select(BudgetEntry)
            .where(
                or_(
                    BudgetEntry.entry_type == "subscription",
                    BudgetEntry.is_recurring.is_(True),
                )
            )
            .order_by(
                BudgetEntry.billing_day.is_(None).asc(),
                BudgetEntry.billing_day.asc(),
                BudgetEntry.id.desc(),
            )
        ).scalars()
    )
    subscriptions = [_serialize_entry(r) for r in sub_rows]
    subscriptions_monthly_total = round(sum(r.amount for r in sub_rows), 2)

    currency = selected_month_rows[0].currency if selected_month_rows else "TRY"

    return FinanceSummaryResponse(
        year=resolved_year,
        month=resolved_month,
        month_label=month_label,
        currency=currency,
        total_income=total_income,
        total_expense=total_expense,
        total_saving=total_saving,
        total_subscription=total_subscription,
        net_balance=net_balance,
        savings_rate_pct=savings_rate_pct,
        category_breakdown=category_breakdown,
        trend_6m=trend_6m,
        subscriptions=subscriptions,
        subscriptions_monthly_total=subscriptions_monthly_total,
    )


def create_budget_entry(
    db: Session,
    payload: BudgetEntryCreate,
) -> BudgetEntryResponse:
    """Yeni gelir, gider, birikim veya abonelik kaydı oluştur."""
    if payload.amount <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tutar sıfırdan büyük olmalıdır.",
        )

    is_recurring = True if payload.entry_type == "subscription" else bool(payload.is_recurring)
    entry = BudgetEntry(
        entry_date=payload.entry_date,
        entry_type=payload.entry_type,
        category=payload.category.strip(),
        title=payload.title.strip(),
        amount=round(float(payload.amount), 2),
        currency=(payload.currency or "TRY").strip().upper(),
        is_recurring=is_recurring,
        billing_day=payload.billing_day,
        notes=_clean_optional_text(payload.notes),
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return _serialize_entry(entry)


def update_budget_entry(
    db: Session,
    entry_id: int,
    payload: BudgetEntryUpdate,
) -> BudgetEntryResponse:
    """Mevcut bütçe kaydını güncelle."""
    entry = get_entry_or_404(db, entry_id)
    updates = payload.model_dump(exclude_unset=True)

    if "amount" in updates and (updates["amount"] is None or updates["amount"] <= 0):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tutar sıfırdan büyük olmalıdır.",
        )

    if "title" in updates and isinstance(updates["title"], str):
        updates["title"] = updates["title"].strip()
    if "category" in updates and isinstance(updates["category"], str):
        updates["category"] = updates["category"].strip()
    if "currency" in updates and isinstance(updates["currency"], str):
        updates["currency"] = updates["currency"].strip().upper() or "TRY"
    if "amount" in updates and updates["amount"] is not None:
        updates["amount"] = round(float(updates["amount"]), 2)
    if "notes" in updates:
        updates["notes"] = _clean_optional_text(updates["notes"])

    for field, value in updates.items():
        setattr(entry, field, value)

    if entry.entry_type == "subscription" and "is_recurring" not in updates:
        entry.is_recurring = True

    db.commit()
    db.refresh(entry)
    return _serialize_entry(entry)


def delete_budget_entry(db: Session, entry_id: int) -> None:
    """Bütçe kaydını sil."""
    entry = get_entry_or_404(db, entry_id)
    db.delete(entry)
    db.commit()


# ---------------------------------------------------------------------------
# Wishlist CRUD & Summary
# ---------------------------------------------------------------------------
def get_wishlist_item_or_404(db: Session, item_id: int) -> WishlistItem:
    item = db.get(WishlistItem, item_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="İstek listesi öğesi bulunamadı.",
        )
    return item


def _build_wishlist_summary(all_items: list[WishlistItem]) -> WishlistSummaryResponse:
    total_items = len(all_items)
    purchased_count = sum(1 for it in all_items if it.is_purchased)
    pending_count = total_items - purchased_count
    pending_estimated_total = round(
        sum(
            float(it.estimated_price)
            for it in all_items
            if not it.is_purchased and it.estimated_price is not None
        ),
        2,
    )
    return WishlistSummaryResponse(
        total_items=total_items,
        pending_count=pending_count,
        purchased_count=purchased_count,
        pending_estimated_total=pending_estimated_total,
    )


def get_wishlist_summary(db: Session) -> WishlistSummaryResponse:
    """Tüm istek listesi için özet sayılar ve bekleyen tahmini toplam."""
    all_items = list(db.execute(select(WishlistItem)).scalars())
    return _build_wishlist_summary(all_items)


def list_wishlist_items(
    db: Session,
    status_filter: str = "all",
    category: Optional[str] = None,
    priority: Optional[str] = None,
) -> WishlistListResponse:
    """İstek listesi öğelerini (önce alınmayanlar, sonra yüksek öncelik, sonra yeni tarih) listele."""
    all_items = list(db.execute(select(WishlistItem)).scalars())
    summary = _build_wishlist_summary(all_items)

    filtered = list(all_items)
    clean_status = (status_filter or "all").strip().lower()
    if clean_status == "pending":
        filtered = [it for it in filtered if not it.is_purchased]
    elif clean_status == "purchased":
        filtered = [it for it in filtered if it.is_purchased]

    if category and category.strip():
        target_cat = normalize_turkish(category)
        filtered = [it for it in filtered if normalize_turkish(it.category) == target_cat]

    if priority and priority.strip():
        clean_priority = priority.strip().lower()
        if clean_priority in _VALID_PRIORITIES:
            filtered = [it for it in filtered if it.priority == clean_priority]

    filtered.sort(
        key=lambda it: (
            1 if it.is_purchased else 0,
            _PRIORITY_RANK.get(it.priority, 1),
            -(it.created_at.timestamp() if it.created_at else 0.0),
            -it.id,
        )
    )

    return WishlistListResponse(
        items=[_serialize_wishlist_item(it) for it in filtered],
        summary=summary,
    )


def create_wishlist_item(
    db: Session,
    payload: WishlistItemCreate,
) -> WishlistItemResponse:
    """Yeni istek listesi öğesi ekle."""
    estimated_price = (
        round(float(payload.estimated_price), 2)
        if payload.estimated_price is not None
        else None
    )
    item = WishlistItem(
        title=payload.title.strip(),
        category=(payload.category or "personal").strip(),
        estimated_price=estimated_price,
        currency=(payload.currency or "TRY").strip().upper(),
        priority=payload.priority,
        image_url=_clean_optional_text(payload.image_url),
        link_url=_clean_optional_text(payload.link_url),
        is_purchased=bool(payload.is_purchased),
        notes=_clean_optional_text(payload.notes),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _serialize_wishlist_item(item)


def update_wishlist_item(
    db: Session,
    item_id: int,
    payload: WishlistItemUpdate,
) -> WishlistItemResponse:
    """İstek listesi öğesini güncelle; yerel görsel değiştiyse eskisini güvenli temizle."""
    item = get_wishlist_item_or_404(db, item_id)
    updates = payload.model_dump(exclude_unset=True)
    old_image_url = item.image_url

    if "title" in updates and isinstance(updates["title"], str):
        updates["title"] = updates["title"].strip()
    if "category" in updates and isinstance(updates["category"], str):
        updates["category"] = updates["category"].strip() or "personal"
    if "currency" in updates and isinstance(updates["currency"], str):
        updates["currency"] = updates["currency"].strip().upper() or "TRY"
    if "estimated_price" in updates and updates["estimated_price"] is not None:
        updates["estimated_price"] = round(float(updates["estimated_price"]), 2)
    for opt_field in ("image_url", "link_url", "notes"):
        if opt_field in updates:
            updates[opt_field] = _clean_optional_text(updates[opt_field])

    for field, value in updates.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)

    if "image_url" in updates and old_image_url and old_image_url != item.image_url:
        _safe_delete_local_image(old_image_url)

    return _serialize_wishlist_item(item)


def toggle_wishlist_item(db: Session, item_id: int) -> WishlistItemResponse:
    """İstek öğesinin alındı (is_purchased) durumunu tek tıkla aç/kapa."""
    item = get_wishlist_item_or_404(db, item_id)
    item.is_purchased = not item.is_purchased
    db.commit()
    db.refresh(item)
    return _serialize_wishlist_item(item)


def delete_wishlist_item(db: Session, item_id: int) -> None:
    """İstek öğesini sil ve varsa ilişkili yerel medya görselini diskten güvenli sil."""
    item = get_wishlist_item_or_404(db, item_id)
    image_url = item.image_url
    db.delete(item)
    db.commit()
    _safe_delete_local_image(image_url)
