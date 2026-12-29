from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from uuid import UUID


class TaskStatus(StrEnum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"


class EventType(StrEnum):
    CREATED = "task.created"
    STATUS_CHANGED = "task.status_changed"
    COMPLETED = "task.completed"
    DELETED = "task.deleted"


@dataclass(frozen=True, slots=True)
class TaskEvent:
    """Something that happened to a task, with the state it was left in."""

    event_id: UUID
    type: EventType
    occurred_at: datetime
    task_id: UUID
    owner_id: UUID
    title: str
    status: TaskStatus
    version: int
    created_at: datetime
    completed_at: datetime | None

    @property
    def deletes_task(self) -> bool:
        return self.type is EventType.DELETED
