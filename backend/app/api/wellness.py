"""Physical Wellness API router — Workouts (M10-11), Nutrition & Water (M12), Sleep & Biometrics (M13)."""

from __future__ import annotations

from datetime import date as DateType
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas import (
    BiometricTrendResponse,
    DailyBiometricRead,
    DailyBiometricUpsert,
    NutritionDayResponse,
    NutritionLogCreate,
    NutritionLogRead,
    NutritionSummaryResponse,
    WaterAddRequest,
    WaterAddResponse,
    WorkoutGenerateResponse,
    WorkoutLogCreate,
    WorkoutLogRead,
    WorkoutLogUpdate,
    WorkoutStatsResponse,
    WorkoutWeekResponse,
)
from app.services import wellness_service

router = APIRouter(prefix="/wellness", tags=["Wellness — Fitness, Nutrition & Biometrics"])


# ---------------------------------------------------------------------------
# Modül 10 & 11: Weekly Workouts & Performance Logbook
# ---------------------------------------------------------------------------
@router.get(
    "/workouts/week",
    response_model=WorkoutWeekResponse,
    summary="Haftalık 7 günlük antrenman planını getir",
)
def get_weekly_workouts(
    start_date: Optional[DateType] = Query(
        default=None,
        description="Haftayı belirleyen tarih (YYYY-MM-DD). Otomatik Pazartesi–Pazar aralığına hizalanır.",
    ),
    db: Session = Depends(get_db),
) -> WorkoutWeekResponse:
    return wellness_service.get_weekly_workouts(db, start_date or DateType.today())


@router.post(
    "/workouts/generate-default",
    response_model=WorkoutGenerateResponse,
    summary="Çarşamba / Cuma / Pazar varsayılan Full Body şablonunu oluştur (idempotent)",
)
def generate_default_workouts(
    start_date: Optional[DateType] = Query(default=None),
    db: Session = Depends(get_db),
) -> WorkoutGenerateResponse:
    return wellness_service.generate_default_weekly_workouts(
        db, start_date or DateType.today()
    )


@router.get(
    "/workouts/stats",
    response_model=WorkoutStatsResponse,
    summary="Son 30 gün antrenman istatistikleri, tür dağılımı ve ortalama RPE",
)
def get_workout_stats(
    days: int = Query(default=30, ge=7, le=180),
    db: Session = Depends(get_db),
) -> WorkoutStatsResponse:
    return wellness_service.get_workout_stats(db, days=days)


@router.post(
    "/workouts",
    response_model=WorkoutLogRead,
    status_code=status.HTTP_201_CREATED,
    summary="Yeni antrenman veya aktif dinlenme kaydı ekle",
)
def create_workout(
    payload: WorkoutLogCreate,
    db: Session = Depends(get_db),
) -> WorkoutLogRead:
    return wellness_service.create_workout(db, payload)


@router.patch(
    "/workouts/{workout_id}",
    response_model=WorkoutLogRead,
    summary="Antrenman kaydını güncelle (gün kaydırma, tür, süre, RPE, not)",
)
def update_workout(
    workout_id: int,
    payload: WorkoutLogUpdate,
    db: Session = Depends(get_db),
) -> WorkoutLogRead:
    return wellness_service.update_workout(db, workout_id, payload)


@router.patch(
    "/workouts/{workout_id}/toggle",
    response_model=WorkoutLogRead,
    summary="Antrenmanın tamamlanma durumunu değiştir",
)
def toggle_workout(
    workout_id: int,
    db: Session = Depends(get_db),
) -> WorkoutLogRead:
    return wellness_service.toggle_workout(db, workout_id)


@router.delete(
    "/workouts/{workout_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Antrenman kaydını sil",
)
def delete_workout(
    workout_id: int,
    db: Session = Depends(get_db),
) -> Response:
    wellness_service.delete_workout(db, workout_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Modül 12: Nutrition & Hydration
# ---------------------------------------------------------------------------
@router.post(
    "/water",
    response_model=WaterAddResponse,
    summary="Günlük su tüketimini hızlı güncelle (+250 / +500 / -250 ml)",
)
def add_water(
    payload: WaterAddRequest,
    db: Session = Depends(get_db),
) -> WaterAddResponse:
    return wellness_service.add_water(db, payload)


@router.get(
    "/nutrition/summary",
    response_model=NutritionSummaryResponse,
    summary="Son 7 günün su tüketimi ve öğün denge özeti",
)
def get_nutrition_summary(
    end_date: Optional[DateType] = Query(default=None),
    db: Session = Depends(get_db),
) -> NutritionSummaryResponse:
    return wellness_service.get_nutrition_summary(db, end_date or DateType.today())


@router.get(
    "/nutrition",
    response_model=NutritionDayResponse,
    summary="Seçili günün öğün ve su kayıtlarını getir",
)
def get_nutrition_for_date(
    selected_date: Optional[DateType] = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
) -> NutritionDayResponse:
    return wellness_service.get_nutrition_for_date(db, selected_date or DateType.today())


@router.post(
    "/nutrition",
    response_model=NutritionLogRead,
    status_code=status.HTTP_201_CREATED,
    summary="Yeni öğün ekle veya mevcut öğünü güncelle",
)
def create_or_update_nutrition(
    payload: NutritionLogCreate,
    db: Session = Depends(get_db),
) -> NutritionLogRead:
    return wellness_service.create_or_update_nutrition(db, payload)


@router.delete(
    "/nutrition/{nutrition_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Öğün kaydını sil",
)
def delete_nutrition(
    nutrition_id: int,
    db: Session = Depends(get_db),
) -> Response:
    wellness_service.delete_nutrition(db, nutrition_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Modül 13: Sleep & Energy Biometrics
# ---------------------------------------------------------------------------
@router.get(
    "/biometrics/trend",
    response_model=BiometricTrendResponse,
    summary="Son N günün uyku süresi, kalitesi ve enerji seviyesi trendi",
)
def get_biometric_trend(
    days: int = Query(default=14, ge=3, le=90),
    end_date: Optional[DateType] = Query(default=None),
    db: Session = Depends(get_db),
) -> BiometricTrendResponse:
    return wellness_service.get_biometric_trend(db, days=days, end_date=end_date)


@router.get(
    "/biometrics",
    response_model=Optional[DailyBiometricRead],
    summary="Seçili günün uyku ve enerji kaydını getir",
)
def get_biometric_for_date(
    selected_date: Optional[DateType] = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
) -> Optional[DailyBiometricRead]:
    return wellness_service.get_biometric_for_date(db, selected_date or DateType.today())


@router.put(
    "/biometrics/{target_date}",
    response_model=DailyBiometricRead,
    summary="Seçili gün için uyku ve enerji kaydı oluştur veya güncelle (upsert)",
)
def upsert_biometric(
    target_date: DateType,
    payload: DailyBiometricUpsert,
    db: Session = Depends(get_db),
) -> DailyBiometricRead:
    return wellness_service.upsert_biometric_for_date(db, target_date, payload)
