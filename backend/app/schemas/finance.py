"""Pydantic v2 schemas for Personal Budget Tracker & Wishlist (v3.0)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.phase import ORMModel

BudgetEntryType = Literal["income", "expense", "saving", "subscription"]
WishlistPriority = Literal["low", "medium", "high"]


# ---------------------------------------------------------------------------
# Budget Entries
# ---------------------------------------------------------------------------
class BudgetEntryBase(BaseModel):
    entry_date: date
    entry_type: BudgetEntryType
    category: str = Field(..., min_length=1, max_length=80)
    title: str = Field(..., min_length=1, max_length=200)
    amount: float = Field(..., ge=0.0)
    currency: str = Field(default="TRY", min_length=1, max_length=8)
    is_recurring: bool = False
    billing_day: Optional[int] = Field(default=None, ge=1, le=31)
    notes: Optional[str] = None


class BudgetEntryCreate(BudgetEntryBase):
    amount: float = Field(..., gt=0.0)


class BudgetEntryUpdate(BaseModel):
    entry_date: Optional[date] = None
    entry_type: Optional[BudgetEntryType] = None
    category: Optional[str] = Field(default=None, min_length=1, max_length=80)
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    amount: Optional[float] = Field(default=None, gt=0.0)
    currency: Optional[str] = Field(default=None, min_length=1, max_length=8)
    is_recurring: Optional[bool] = None
    billing_day: Optional[int] = Field(default=None, ge=1, le=31)
    notes: Optional[str] = None


class BudgetEntryRead(ORMModel, BudgetEntryBase):
    id: int
    created_at: datetime
    updated_at: datetime


class BudgetEntryResponse(BudgetEntryRead):
    """REST API bütçe hareketi yanıt şeması."""


# ---------------------------------------------------------------------------
# Finance Summary & 6-Month Cashflow
# ---------------------------------------------------------------------------
class CategorySpendItem(BaseModel):
    category: str
    amount: float
    percentage: float
    count: int


class CashflowMonthPoint(BaseModel):
    year: int
    month: int
    label: str
    income: float
    outflow: float
    saving: float


class FinanceSummaryResponse(BaseModel):
    year: int
    month: int
    month_label: str
    currency: str = "TRY"
    total_income: float
    total_expense: float
    total_saving: float
    total_subscription: float
    net_balance: float
    savings_rate_pct: int
    category_breakdown: list[CategorySpendItem]
    trend_6m: list[CashflowMonthPoint]
    subscriptions: list[BudgetEntryResponse]
    subscriptions_monthly_total: float


# ---------------------------------------------------------------------------
# Wishlist Items
# ---------------------------------------------------------------------------
class WishlistItemBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    category: str = Field(default="personal", min_length=1, max_length=80)
    estimated_price: Optional[float] = Field(default=None, ge=0.0)
    currency: str = Field(default="TRY", min_length=1, max_length=8)
    priority: WishlistPriority = "medium"
    image_url: Optional[str] = Field(default=None, max_length=500)
    link_url: Optional[str] = Field(default=None, max_length=500)
    is_purchased: bool = False
    notes: Optional[str] = None


class WishlistItemCreate(WishlistItemBase):
    pass


class WishlistItemUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    category: Optional[str] = Field(default=None, min_length=1, max_length=80)
    estimated_price: Optional[float] = Field(default=None, ge=0.0)
    currency: Optional[str] = Field(default=None, min_length=1, max_length=8)
    priority: Optional[WishlistPriority] = None
    image_url: Optional[str] = Field(default=None, max_length=500)
    link_url: Optional[str] = Field(default=None, max_length=500)
    is_purchased: Optional[bool] = None
    notes: Optional[str] = None


class WishlistItemRead(ORMModel, WishlistItemBase):
    id: int
    created_at: datetime
    updated_at: datetime


class WishlistItemResponse(WishlistItemRead):
    """REST API istek listesi öğesi yanıt şeması."""


class WishlistSummaryResponse(BaseModel):
    total_items: int
    pending_count: int
    purchased_count: int
    pending_estimated_total: float


class WishlistListResponse(BaseModel):
    items: list[WishlistItemResponse]
    summary: WishlistSummaryResponse
