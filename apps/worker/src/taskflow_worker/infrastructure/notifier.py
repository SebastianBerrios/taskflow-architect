import logging

from taskflow_worker.domain.events import TaskEvent

logger = logging.getLogger(__name__)


class LogNotifier:
    """Simulated notification. An e-mail or SES adapter would replace this class."""

    async def task_completed(self, event: TaskEvent) -> None:
        logger.info(
            "NOTIFICATION to user %s: your task %r is done",
            event.owner_id,
            event.title,
        )
