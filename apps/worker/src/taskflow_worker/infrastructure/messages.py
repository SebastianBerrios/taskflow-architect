"""Wire format of the events. Contract: contracts/events/task-event.schema.json"""

from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from taskflow_worker.domain.events import EventType, TaskEvent, TaskStatus


class _Wire(BaseModel):
    # Unknown fields are ignored on purpose (tolerant reader): the producer can
    # add one without breaking consumers that are already deployed.
    model_config = ConfigDict(alias_generator=to_camel, extra="ignore")


class TaskData(_Wire):
    task_id: UUID
    owner_id: UUID
    title: str = Field(min_length=1, max_length=120)
    status: TaskStatus
    version: int = Field(ge=1)
    created_at: AwareDatetime
    completed_at: AwareDatetime | None


class EventMessage(_Wire):
    event_id: UUID
    type: EventType
    schema_version: Literal[1]
    occurred_at: AwareDatetime
    data: TaskData

    def to_domain(self) -> TaskEvent:
        return TaskEvent(
            event_id=self.event_id,
            type=self.type,
            occurred_at=self.occurred_at,
            **self.data.model_dump(),
        )
