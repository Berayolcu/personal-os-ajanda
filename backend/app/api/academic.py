"""Academic Courses, Resit Exams (Büt), and Exam Topics API router (Modül 7)."""

from __future__ import annotations

from datetime import date as DateType
from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas import (
    CourseCreate,
    CourseRead,
    CourseUpdate,
    ExamCreate,
    ExamRead,
    ExamTopicCreate,
    ExamTopicRead,
    ExamTopicUpdate,
    ExamUpdate,
)
from app.services import academic_service

router = APIRouter(prefix="/academic", tags=["Academic & Resit (Büt)"])


# ---------------------------------------------------------------------------
# Courses
# ---------------------------------------------------------------------------
@router.get(
    "/courses",
    response_model=list[CourseRead],
    summary="Tüm dersleri ve konularını listele",
)
def list_courses(db: Session = Depends(get_db)) -> list[CourseRead]:
    return academic_service.list_courses(db)


@router.post(
    "/courses",
    response_model=CourseRead,
    status_code=status.HTTP_201_CREATED,
    summary="Yeni ders ekle",
)
def create_course(payload: CourseCreate, db: Session = Depends(get_db)) -> CourseRead:
    return academic_service.create_course(db, payload)


@router.patch(
    "/courses/{course_id}",
    response_model=CourseRead,
    summary="Ders bilgilerini güncelle",
)
def update_course(
    course_id: int,
    payload: CourseUpdate,
    db: Session = Depends(get_db),
) -> CourseRead:
    return academic_service.update_course(db, course_id, payload)


@router.delete(
    "/courses/{course_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Dersi ve bağlı sınav/konularını sil",
)
def delete_course(course_id: int, db: Session = Depends(get_db)) -> Response:
    academic_service.delete_course(db, course_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Exams
# ---------------------------------------------------------------------------
@router.get(
    "/exams",
    response_model=list[ExamRead],
    summary="Tüm sınavları kalan gün (days_remaining) hesabıyla listele",
)
def list_exams(
    reference_date: Optional[DateType] = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
) -> list[ExamRead]:
    return academic_service.list_exams(db, reference_date)


@router.post(
    "/exams",
    response_model=ExamRead,
    status_code=status.HTTP_201_CREATED,
    summary="Yeni sınav / bütünleme kaydı ekle",
)
def create_exam(payload: ExamCreate, db: Session = Depends(get_db)) -> ExamRead:
    return academic_service.create_exam(db, payload)


@router.patch(
    "/exams/{exam_id}",
    response_model=ExamRead,
    summary="Sınav kaydını güncelle",
)
def update_exam(
    exam_id: int,
    payload: ExamUpdate,
    db: Session = Depends(get_db),
) -> ExamRead:
    return academic_service.update_exam(db, exam_id, payload)


@router.delete(
    "/exams/{exam_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Sınav kaydını sil",
)
def delete_exam(exam_id: int, db: Session = Depends(get_db)) -> Response:
    academic_service.delete_exam(db, exam_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Exam Topics
# ---------------------------------------------------------------------------
@router.get(
    "/courses/{course_id}/topics",
    response_model=list[ExamTopicRead],
    summary="Bir derse ait tüm konuları getir",
)
def list_course_topics(
    course_id: int, db: Session = Depends(get_db)
) -> list[ExamTopicRead]:
    return academic_service.list_course_topics(db, course_id)


@router.post(
    "/courses/{course_id}/topics",
    response_model=ExamTopicRead,
    status_code=status.HTTP_201_CREATED,
    summary="Derse yeni konu ekle",
)
def create_topic(
    course_id: int,
    payload: ExamTopicCreate,
    db: Session = Depends(get_db),
) -> ExamTopicRead:
    return academic_service.create_topic(db, course_id, payload)


@router.patch(
    "/topics/{topic_id}",
    response_model=ExamTopicRead,
    summary="Konu durumunu, çıkmış soru işaretini veya notunu güncelle",
)
def update_topic(
    topic_id: int,
    payload: ExamTopicUpdate,
    db: Session = Depends(get_db),
) -> ExamTopicRead:
    return academic_service.update_topic(db, topic_id, payload)


@router.patch(
    "/topics/{topic_id}/toggle-past-paper",
    response_model=ExamTopicRead,
    summary="Konunun çıkmış soru çözüldü durumunu değiştir",
)
def toggle_past_paper(
    topic_id: int, db: Session = Depends(get_db)
) -> ExamTopicRead:
    return academic_service.toggle_topic_past_paper(db, topic_id)


@router.delete(
    "/topics/{topic_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Konuyu sil",
)
def delete_topic(topic_id: int, db: Session = Depends(get_db)) -> Response:
    academic_service.delete_topic(db, topic_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
