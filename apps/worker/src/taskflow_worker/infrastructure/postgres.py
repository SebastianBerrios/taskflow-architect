from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any
from uuid import UUID

from psycopg import AsyncConnection
from psycopg_pool import AsyncConnectionPool

from taskflow_worker.domain.events import TaskEvent
from taskflow_worker.domain.report import TaskMetrics


class PostgresProjection:
    def __init__(self, connection: AsyncConnection[Any]) -> None:
        self._connection = connection

    async def mark_processed(self, event_id: UUID) -> bool:
        cursor = await self._connection.execute(
            "INSERT INTO processed_events (event_id) VALUES (%s) ON CONFLICT DO NOTHING",
            (event_id,),
        )
        return cursor.rowcount == 1

    async def apply(self, event: TaskEvent) -> bool:
        # The WHERE clause discards events older than what is stored, and a
        # deleted task keeps its row so a late event cannot bring it back.
        cursor = await self._connection.execute(
            """
            INSERT INTO task_projection AS current
                (task_id, owner_id, status, version, created_at, completed_at,
                 deleted, last_event_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (task_id) DO UPDATE SET
                status = excluded.status,
                version = excluded.version,
                completed_at = excluded.completed_at,
                deleted = excluded.deleted,
                last_event_at = excluded.last_event_at
            WHERE current.version < excluded.version
            """,
            (
                event.task_id,
                event.owner_id,
                event.status.value,
                event.version,
                event.created_at,
                event.completed_at,
                event.deletes_task,
                event.occurred_at,
            ),
        )
        return cursor.rowcount == 1


class PostgresStore:
    """Implements both the write side and the read side of the projection."""

    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[PostgresProjection]:
        async with self._pool.connection() as connection, connection.transaction():
            yield PostgresProjection(connection)

    async def metrics_for(self, owner_id: UUID) -> TaskMetrics:
        async with self._pool.connection() as connection:
            cursor = await connection.execute(
                """
                SELECT
                  count(*) FILTER (WHERE status = 'pending' AND NOT deleted),
                  count(*) FILTER (WHERE status = 'in_progress' AND NOT deleted),
                  count(*) FILTER (WHERE status = 'completed' AND NOT deleted),
                  avg(extract(epoch FROM completed_at - created_at))
                    FILTER (WHERE status = 'completed' AND NOT deleted),
                  max(last_event_at)
                FROM task_projection
                WHERE owner_id = %s
                """,
                (owner_id,),
            )
            row = await cursor.fetchone()
        assert row is not None  # An aggregate without GROUP BY returns one row.
        pending, in_progress, completed, average, last_event_at = row
        return TaskMetrics(
            pending=pending,
            in_progress=in_progress,
            completed=completed,
            average_resolution_seconds=None if average is None else float(average),
            last_event_at=last_event_at,
        )

    async def ping(self) -> bool:
        try:
            async with self._pool.connection(timeout=2) as connection:
                await connection.execute("SELECT 1")
        except Exception:
            return False
        return True
