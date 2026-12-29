"""Queue topology and consumer."""

#   taskflow.events ──task.*──> analytics.tasks ──rejected──> analytics.tasks.dlq
#                                 ▲        │
#                                 │     failed
#                           after a delay  ▼
#                                analytics.tasks.retry

import asyncio
import logging
from dataclasses import dataclass

import aio_pika
from aio_pika.abc import (
    AbstractIncomingMessage,
    AbstractRobustChannel,
    AbstractRobustConnection,
    AbstractRobustQueue,
)
from pydantic import ValidationError

from taskflow_worker.application.process_event import ProcessTaskEvent
from taskflow_worker.infrastructure.messages import EventMessage

logger = logging.getLogger(__name__)

ATTEMPTS_HEADER = "x-attempts"


@dataclass(frozen=True)
class Topology:
    exchange: str = "taskflow.events"
    dead_letter_exchange: str = "taskflow.dlx"
    queue: str = "analytics.tasks"

    @property
    def retry_queue(self) -> str:
        return f"{self.queue}.retry"

    @property
    def dead_letter_queue(self) -> str:
        return f"{self.queue}.dlq"


async def declare(
    channel: AbstractRobustChannel, topology: Topology, delay_ms: int
) -> AbstractRobustQueue:
    """Declares everything the consumer needs; running it again changes nothing."""
    events = await channel.declare_exchange(topology.exchange, "topic", durable=True)
    dead_letters = await channel.declare_exchange(
        topology.dead_letter_exchange, "direct", durable=True
    )

    # Quorum queues: replicated and durable, the recommended type in RabbitMQ 4.
    dead = await channel.declare_queue(
        topology.dead_letter_queue, durable=True, arguments={"x-queue-type": "quorum"}
    )
    await dead.bind(dead_letters, routing_key=topology.queue)

    queue = await channel.declare_queue(
        topology.queue,
        durable=True,
        arguments={
            "x-queue-type": "quorum",
            "x-dead-letter-exchange": topology.dead_letter_exchange,
            "x-dead-letter-routing-key": topology.queue,
        },
    )
    await queue.bind(events, routing_key="task.*")

    # Nobody consumes the retry queue: messages expire and return to the main one.
    await channel.declare_queue(
        topology.retry_queue,
        durable=True,
        arguments={
            "x-queue-type": "quorum",
            "x-message-ttl": delay_ms,
            "x-dead-letter-exchange": "",
            "x-dead-letter-routing-key": topology.queue,
        },
    )
    return queue


class TaskEventConsumer:
    def __init__(
        self,
        url: str,
        handler: ProcessTaskEvent,
        topology: Topology | None = None,
        *,
        max_attempts: int = 5,
        retry_delay_ms: int = 5000,
    ) -> None:
        self._url = url
        self._handler = handler
        self._topology = topology or Topology()
        self._max_attempts = max_attempts
        self._retry_delay_ms = retry_delay_ms
        self._connection: AbstractRobustConnection | None = None
        self._channel: AbstractRobustChannel | None = None

    @property
    def is_connected(self) -> bool:
        return self._connection is not None and self._connection.connected.is_set()

    async def start(self) -> None:
        """Waits for the broker; once connected, aio-pika reconnects by itself."""
        delay = 1
        while True:
            try:
                connection = await aio_pika.connect_robust(self._url)
                break
            except (OSError, aio_pika.exceptions.AMQPError) as error:
                logger.warning("broker unavailable, retrying in %ss: %s", delay, error)
                await asyncio.sleep(delay)
                delay = min(delay * 2, 30)

        channel = await connection.channel()
        # Bounds how many messages are in flight, so a backlog cannot flood us.
        await channel.set_qos(prefetch_count=10)
        queue = await declare(channel, self._topology, self._retry_delay_ms)
        self._connection, self._channel = connection, channel
        await queue.consume(self._on_message)
        logger.info("consuming from %s", self._topology.queue)

    async def stop(self) -> None:
        if self._connection is not None:
            await self._connection.close()

    async def _on_message(self, message: AbstractIncomingMessage) -> None:
        try:
            event = EventMessage.model_validate_json(message.body).to_domain()
        except ValidationError as error:
            # Retrying a malformed message can never work: straight to the DLQ.
            logger.error("invalid event %s: %s", message.message_id, error)
            await message.reject(requeue=False)
            return

        try:
            outcome = await self._handler.execute(event)
        except Exception:
            logger.exception("could not process event %s", event.event_id)
            await self._retry_later(message)
            return

        logger.info("event %s %s: %s", event.event_id, event.type, outcome)
        await message.ack()

    async def _retry_later(self, message: AbstractIncomingMessage) -> None:
        attempts = int(str(message.headers.get(ATTEMPTS_HEADER, 0))) + 1
        if attempts >= self._max_attempts:
            logger.error(
                "giving up on %s after %s attempts", message.message_id, attempts
            )
            await message.reject(requeue=False)
            return

        assert self._channel is not None
        # Publish the copy before acking the original: a crash in between
        # duplicates the event (harmless) instead of losing it.
        await self._channel.default_exchange.publish(
            aio_pika.Message(
                body=message.body,
                headers={ATTEMPTS_HEADER: attempts},
                message_id=message.message_id,
                content_type=message.content_type,
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            ),
            routing_key=self._topology.retry_queue,
        )
        await message.ack()
