from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from uuid import UUID, uuid4

from taskflow_worker.domain.events import EventType, TaskEvent, TaskStatus

NOW = datetime(2026, 1, 1, 10, 0, tzinfo=UTC)


def make_event(**changes: object) -> TaskEvent:
    values: dict[str, object] = {
        "event_id": uuid4(),
        "type": EventType.CREATED,
        "occurred_at": NOW,
        "task_id": uuid4(),
        "owner_id": uuid4(),
        "title": "Write docs",
        "status": TaskStatus.PENDING,
        "version": 1,
        "created_at": NOW,
        "completed_at": None,
    }
    return TaskEvent(**{**values, **changes})  # type: ignore[arg-type]


class InMemoryStore:
    def __init__(self) -> None:
        self.processed: set[UUID] = set()
        self.tasks: dict[UUID, TaskEvent] = {}

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator["InMemoryStore"]:
        yield self

    async def mark_processed(self, event_id: UUID) -> bool:
        is_new = event_id not in self.processed
        self.processed.add(event_id)
        return is_new

    async def apply(self, event: TaskEvent) -> bool:
        current = self.tasks.get(event.task_id)
        if current and current.version >= event.version:
            return False
        self.tasks[event.task_id] = event
        return True


class RecordingNotifier:
    def __init__(self) -> None:
        self.sent: list[TaskEvent] = []

    async def task_completed(self, event: TaskEvent) -> None:
        self.sent.append(event)
