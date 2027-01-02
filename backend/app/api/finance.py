"""Kişisel Bütçe, Abonelikler ve Görselli İstek Listesi REST API uç noktaları (v3.0)."""

from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.finance import (
    BudgetEntryCreate,
    BudgetEntryResponse,
    BudgetEntryUpdate,
    FinanceSummaryResponse,
    WishlistItemCreate,
    WishlistItemResponse,
    WishlistItemUpdate,
    WishlistListResponse,
    WishlistSummaryResponse,
)
from app.services import finance_service

router = APIRouter(prefix="/finance", tags=["Finance & Wishlist"])


@router.get("/entries", response_model=list[BudgetEntryResponse])
def list_entries(
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    entry_type: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> list[BudgetEntryResponse]:
    """Seçili aydaki gelir, gider, birikim ve abonelik hareketlerini listele."""
    return finance_service.list_budget_entries(
        db=db,
        year=year,
        month=month,
        entry_type=entry_type,
        category=category,
    )


@router.get("/summary", response_model=FinanceSummaryResponse)
def get_summary(
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    db: Session = Depends(get_db),
) -> FinanceSummaryResponse:
    """Seçili ayın bütçe özeti, kategori dağılımı, 6 aylık nakit akışı ve abonelikleri."""
    return finance_service.get_finance_summary(db=db, year=year, month=month)


@router.post(
    "/entries",
    response_model=BudgetEntryResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_entry(
    payload: BudgetEntryCreate,
    db: Session = Depends(get_db),
) -> BudgetEntryResponse:
    """Yeni gelir/gider/birikim/abonelik kaydı ekle."""
    return finance_service.create_budget_entry(db=db, payload=payload)


@router.put("/entries/{entry_id}", response_model=BudgetEntryResponse)
def update_entry(
    entry_id: int,
    payload: BudgetEntryUpdate,
    db: Session = Depends(get_db),
) -> BudgetEntryResponse:
    """Bütçe kaydını güncelle."""
    return finance_service.update_budget_entry(
        db=db,
        entry_id=entry_id,
        payload=payload,
    )


@router.delete("/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(
    entry_id: int,
    db: Session = Depends(get_db),
) -> Response:
    """Bütçe kaydını sil."""
    finance_service.delete_budget_entry(db=db, entry_id=entry_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/wishlist/summary", response_model=WishlistSummaryResponse)
def get_wishlist_summary(
    db: Session = Depends(get_db),
) -> WishlistSummaryResponse:
    """İstek listesi toplam ve bekleyen tutar özeti."""
    return finance_service.get_wishlist_summary(db=db)


@router.get("/wishlist", response_model=WishlistListResponse)
def list_wishlist(
    status_filter: Literal["all", "pending", "purchased"] = Query(
        default="all",
        alias="status",
    ),
    category: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> WishlistListResponse:
    """İstek listesi öğelerini ve özet istatistiklerini döndür."""
    return finance_service.list_wishlist_items(
        db=db,
        status_filter=status_filter,
        category=category,
        priority=priority,
    )


@router.post(
    "/wishlist",
    response_model=WishlistItemResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_wishlist_item(
    payload: WishlistItemCreate,
    db: Session = Depends(get_db),
) -> WishlistItemResponse:
    """Yeni istek listesi öğesi ekle."""
    return finance_service.create_wishlist_item(db=db, payload=payload)


@router.put("/wishlist/{item_id}", response_model=WishlistItemResponse)
def update_wishlist_item(
    item_id: int,
    payload: WishlistItemUpdate,
    db: Session = Depends(get_db),
) -> WishlistItemResponse:
    """İstek listesi öğesini güncelle."""
    return finance_service.update_wishlist_item(
        db=db,
        item_id=item_id,
        payload=payload,
    )


@router.patch("/wishlist/{item_id}/toggle", response_model=WishlistItemResponse)
def toggle_wishlist_item(
    item_id: int,
    db: Session = Depends(get_db),
) -> WishlistItemResponse:
    """İstek öğesinin alındı (is_purchased) durumunu tek tıkla aç/kapa."""
    return finance_service.toggle_wishlist_item(db=db, item_id=item_id)


@router.delete("/wishlist/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_wishlist_item(
    item_id: int,
    db: Session = Depends(get_db),
) -> Response:
    """İstek listesi öğesini ve yerel görselini sil."""
    finance_service.delete_wishlist_item(db=db, item_id=item_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
