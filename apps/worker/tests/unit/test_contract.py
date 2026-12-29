"""The consumer side of the contract; the API tests the producer side."""

import json
import os
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator, FormatChecker
from pydantic import ValidationError

from taskflow_worker.domain.events import EventType, TaskStatus
from taskflow_worker.infrastructure.messages import EventMessage

CONTRACTS = Path(
    os.environ.get("CONTRACTS_DIR") or Path(__file__).parents[4] / "contracts"
)
SCHEMA = json.loads((CONTRACTS / "events/task-event.schema.json").read_text("utf-8"))
EXAMPLE = (CONTRACTS / "events/examples/task-completed.json").read_text("utf-8")


def test_the_example_respects_the_schema():
    Draft202012Validator(SCHEMA, format_checker=FormatChecker()).validate(
        json.loads(EXAMPLE)
    )


def test_the_consumer_understands_the_example():
    event = EventMessage.model_validate_json(EXAMPLE).to_domain()

    assert event.type is EventType.COMPLETED
    assert event.status is TaskStatus.COMPLETED
    assert event.version == 2


def test_the_consumer_knows_every_value_the_schema_allows():
    properties = SCHEMA["properties"]

    assert set(properties["type"]["enum"]) == {item.value for item in EventType}
    assert set(properties["data"]["properties"]["status"]["enum"]) == {
        item.value for item in TaskStatus
    }


def test_new_fields_from_the_producer_are_tolerated():
    message = json.loads(EXAMPLE)
    message["data"]["priority"] = "high"

    EventMessage.model_validate(message)


@pytest.mark.parametrize("field", ["eventId", "type", "schemaVersion", "data"])
def test_a_message_missing_a_required_field_is_rejected(field):
    message = json.loads(EXAMPLE)
    del message[field]

    with pytest.raises(ValidationError):
        EventMessage.model_validate(message)
