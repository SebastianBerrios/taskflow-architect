from enum import StrEnum

from taskflow_worker.application.ports import Notifier, ProjectionStore
from taskflow_worker.domain.events import EventType, TaskEvent


class Outcome(StrEnum):
    APPLIED = "applied"
    DUPLICATE = "duplicate"
    STALE = "stale"


class ProcessTaskEvent:
    """Idempotent: the broker may deliver an event more than once, or late."""

    def __init__(self, store: ProjectionStore, notifier: Notifier) -> None:
        self._store = store
        self._notifier = notifier

    async def execute(self, event: TaskEvent) -> Outcome:
        # Both writes commit together: an event is never marked as processed
        # without its effect, nor applied twice.
        async with self._store.transaction() as projection:
            if not await projection.mark_processed(event.event_id):
                return Outcome.DUPLICATE
            applied = await projection.apply(event)

        if not applied:
            return Outcome.STALE
        if event.type is EventType.COMPLETED:
            await self._notifier.task_completed(event)
        return Outcome.APPLIED
