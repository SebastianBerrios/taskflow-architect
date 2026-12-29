"""Against a real Postgres and RabbitMQ (see compose.test.yaml)."""

import asyncio
import json
from collections.abc import Awaitable, Callable
from dataclasses import replace
from datetime import timedelta
from uuid import uuid4

import aio_pika
import pytest
from alembic import command
from alembic.config import Config
from psycopg_pool import AsyncConnectionPool

from fakes import NOW, RecordingNotifier, make_event
from taskflow_worker.application.process_event import Outcome, ProcessTaskEvent
from taskflow_worker.config import load_settings
from taskflow_worker.domain.events import EventType, TaskStatus
from taskflow_worker.infrastructure.postgres import PostgresStore
from taskflow_worker.infrastructure.rabbitmq import TaskEventConsumer, Topology
from taskflow_worker.replay import replay

settings = load_settings()


@pytest.fixture(scope="module", autouse=True)
def schema():
    command.upgrade(Config("alembic.ini"), "head")


@pytest.fixture
async def store():
    async with AsyncConnectionPool(settings.database.conninfo, open=False) as pool:
        yield PostgresStore(pool)


async def test_metrics_follow_the_life_of_the_tasks(store):
    process = ProcessTaskEvent(store, RecordingNotifier())
    owner = uuid4()
    first, second = make_event(owner_id=owner), make_event(owner_id=owner)
    done = replace(
        first,
        event_id=uuid4(),
        type=EventType.COMPLETED,
        status=TaskStatus.COMPLETED,
        version=2,
        completed_at=NOW + timedelta(seconds=90),
    )

    for event in (first, second, done):
        await process.execute(event)

    metrics = await store.metrics_for(owner)
    assert (metrics.pending, metrics.completed) == (1, 1)
    assert metrics.average_resolution_seconds == 90


async def test_duplicates_stale_events_and_deletions(store):
    process = ProcessTaskEvent(store, RecordingNotifier())
    created = make_event()
    deleted = replace(created, event_id=uuid4(), type=EventType.DELETED, version=3)
    late = replace(created, event_id=uuid4(), version=2, status=TaskStatus.IN_PROGRESS)

    assert await process.execute(created) is Outcome.APPLIED
    assert await process.execute(created) is Outcome.DUPLICATE
    assert await process.execute(deleted) is Outcome.APPLIED
    assert await process.execute(late) is Outcome.STALE

    metrics = await store.metrics_for(created.owner_id)
    assert (metrics.pending, metrics.in_progress, metrics.completed) == (0, 0, 0)


class Handler:
    """Stands in for the use case, failing the first `failures` times."""

    def __init__(self, failures: int = 0) -> None:
        self.failures = failures
        self.attempts = 0
        self.handled: list[object] = []

    async def execute(self, event):
        self.attempts += 1
        if self.attempts <= self.failures:
            raise RuntimeError("database is down")
        self.handled.append(event)
        return Outcome.APPLIED


def message_body(event_id) -> bytes:
    return json.dumps(
        {
            "eventId": str(event_id),
            "type": "task.created",
            "schemaVersion": 1,
            "occurredAt": NOW.isoformat(),
            "data": {
                "taskId": str(uuid4()),
                "ownerId": str(uuid4()),
                "title": "x",
                "status": "pending",
                "version": 1,
                "createdAt": NOW.isoformat(),
                "completedAt": None,
            },
        }
    ).encode()


async def eventually(check: Callable[[], Awaitable[bool]]) -> None:
    async with asyncio.timeout(10):
        # Polling an external broker: there is no event to await.
        while not await check():  # noqa: ASYNC110
            await asyncio.sleep(0.05)


@pytest.fixture
async def broker():
    """Private queues per test, removed afterwards."""
    name = f"test.{uuid4().hex}"
    topology = Topology(exchange=name, dead_letter_exchange=f"{name}.dlx", queue=name)
    connection = await aio_pika.connect_robust(settings.rabbitmq_url)
    channel = await connection.channel()
    consumers: list[TaskEventConsumer] = []

    class Broker:
        async def consume(self, handler: Handler) -> None:
            consumer = TaskEventConsumer(
                settings.rabbitmq_url,
                handler,  # type: ignore[arg-type]
                topology,
                max_attempts=3,
                retry_delay_ms=100,
            )
            consumers.append(consumer)
            await consumer.start()

        async def publish(self, body: bytes) -> None:
            exchange = await channel.get_exchange(topology.exchange)
            await exchange.publish(aio_pika.Message(body), routing_key="task.created")

        async def dead_letters(self) -> int:
            # A new channel each time: aio-pika caches the queue, and its count.
            async with connection.channel() as fresh:
                queue = await fresh.declare_queue(
                    topology.dead_letter_queue, passive=True
                )
                return queue.declaration_result.message_count or 0

        async def stop_consuming(self) -> None:
            while consumers:
                await consumers.pop().stop()

    broker = Broker()
    broker.topology = topology  # type: ignore[attr-defined]
    yield broker

    await broker.stop_consuming()
    for queue in (topology.queue, topology.retry_queue, topology.dead_letter_queue):
        await channel.queue_delete(queue)
    await channel.exchange_delete(topology.exchange)
    await channel.exchange_delete(topology.dead_letter_exchange)
    await connection.close()


async def test_a_temporary_failure_is_retried(broker):
    handler = Handler(failures=2)
    await broker.consume(handler)

    await broker.publish(message_body(uuid4()))

    async def handled() -> bool:
        return len(handler.handled) == 1

    await eventually(handled)
    assert handler.attempts == 3
    assert await broker.dead_letters() == 0


async def test_a_permanent_failure_is_dead_lettered_and_can_be_replayed(broker):
    failing = Handler(failures=100)
    await broker.consume(failing)

    await broker.publish(message_body(uuid4()))

    async def buried() -> bool:
        return await broker.dead_letters() == 1

    await eventually(buried)
    assert failing.attempts == 3

    await broker.stop_consuming()
    assert await replay(settings.rabbitmq_url, broker.topology) == 1
    healthy = Handler()
    await broker.consume(healthy)

    async def recovered() -> bool:
        return len(healthy.handled) == 1

    await eventually(recovered)


async def test_a_malformed_message_is_dead_lettered_without_retries(broker):
    handler = Handler()
    await broker.consume(handler)

    await broker.publish(b'{"not": "an event"}')

    async def buried() -> bool:
        return await broker.dead_letters() == 1

    await eventually(buried)
    assert handler.attempts == 0
