"""Exports all ORM models so SQLAlchemy Base.metadata discovers every table."""

from app.models.academic import Course, Exam, ExamTopic, StudySession
from app.models.journal import JournalEntry, MoodEntry, SocialEvent
from app.models.phase import Phase, PhaseMilestone
from app.models.preferences import UserPreference
from app.models.task import Habit, HabitLog, Task
from app.models.wellness import DailyBiometric, NutritionLog, WorkoutLog

__all__ = [
    "Course",
    "DailyBiometric",
    "Exam",
    "ExamTopic",
    "Habit",
    "HabitLog",
    "JournalEntry",
    "MoodEntry",
    "NutritionLog",
    "Phase",
    "PhaseMilestone",
    "SocialEvent",
    "StudySession",
    "Task",
    "UserPreference",
    "WorkoutLog",
]
