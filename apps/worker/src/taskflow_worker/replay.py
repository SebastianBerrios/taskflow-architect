"""Moves dead-lettered events back to the main queue, once the cause is fixed.

Usage: docker compose exec worker python -m taskflow_worker.replay
"""

import asyncio

import aio_pika

from taskflow_worker.config import load_settings
from taskflow_worker.infrastructure.rabbitmq import Topology


async def replay(url: str, topology: Topology) -> int:
    connection = await aio_pika.connect_robust(url)
    async with connection:
        channel = await connection.channel()
        dead = await channel.get_queue(topology.dead_letter_queue)
        moved = 0
        # Only what was there at the start: a message that fails again must not loop.
        for _ in range(dead.declaration_result.message_count or 0):
            message = await dead.get(fail=False)
            if message is None:
                break
            await channel.default_exchange.publish(
                aio_pika.Message(
                    body=message.body,
                    message_id=message.message_id,
                    content_type=message.content_type,
                    delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                ),
                routing_key=topology.queue,
            )
            await message.ack()
            moved += 1
        return moved


if __name__ == "__main__":
    moved = asyncio.run(replay(load_settings().rabbitmq_url, Topology()))
    print(f"replayed {moved} event(s)")
