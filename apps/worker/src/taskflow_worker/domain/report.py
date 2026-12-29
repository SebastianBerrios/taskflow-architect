from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True, slots=True)
class TaskMetrics:
    """Raw figures of one user's tasks, as the store knows them."""

    pending: int
    in_progress: int
    completed: int
    average_resolution_seconds: float | None
    last_event_at: datetime | None


@dataclass(frozen=True, slots=True)
class TaskReport:
    generated_at: datetime
    total: int
    pending: int
    in_progress: int
    completed: int
    completion_rate: float
    """Completed over total, between 0 and 1."""
    average_resolution_seconds: float | None
    """From creation to completion; None while nothing has been completed."""
    last_event_at: datetime | None
    """How fresh the data is: the report is eventually consistent."""

    @classmethod
    def build(cls, metrics: TaskMetrics, now: datetime) -> "TaskReport":
        total = metrics.pending + metrics.in_progress + metrics.completed
        average = metrics.average_resolution_seconds
        return cls(
            generated_at=now,
            total=total,
            pending=metrics.pending,
            in_progress=metrics.in_progress,
            completed=metrics.completed,
            completion_rate=round(metrics.completed / total, 4) if total else 0.0,
            average_resolution_seconds=None if average is None else round(average, 1),
            last_event_at=metrics.last_event_at,
        )
