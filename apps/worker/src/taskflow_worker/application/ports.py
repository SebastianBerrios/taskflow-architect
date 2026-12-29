"""What the use cases need from the outside world."""

from contextlib import AbstractAsyncContextManager
from typing import Protocol
from uuid import UUID

from taskflow_worker.domain.events import TaskEvent
from taskflow_worker.domain.report import TaskMetrics, TaskReport


class Projection(Protocol):
    """Writes available inside one transaction."""

    async def mark_processed(self, event_id: UUID) -> bool:
        """Returns False if the event had already been processed."""
        ...

    async def apply(self, event: TaskEvent) -> bool:
        """Returns False if a newer version of the task is already stored."""
        ...


class ProjectionStore(Protocol):
    def transaction(self) -> AbstractAsyncContextManager[Projection]: ...


class MetricsReader(Protocol):
    async def metrics_for(self, owner_id: UUID) -> TaskMetrics: ...


class Notifier(Protocol):
    async def task_completed(self, event: TaskEvent) -> None: ...


class ReportExporter(Protocol):
    """Strategy: one implementation per output format."""

    content_type: str

    def export(self, report: TaskReport) -> str: ...
