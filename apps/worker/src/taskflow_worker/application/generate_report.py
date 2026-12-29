from collections.abc import Callable
from datetime import datetime
from uuid import UUID

from taskflow_worker.application.ports import MetricsReader
from taskflow_worker.domain.report import TaskReport


class GenerateTaskReport:
    def __init__(self, metrics: MetricsReader, clock: Callable[[], datetime]) -> None:
        self._metrics = metrics
        self._clock = clock

    async def execute(self, owner_id: UUID) -> TaskReport:
        return TaskReport.build(await self._metrics.metrics_for(owner_id), self._clock())
