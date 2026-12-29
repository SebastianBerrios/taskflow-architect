"""Composition root: the only module that knows every concrete class."""

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime

import uvicorn
from fastapi import FastAPI
from psycopg_pool import AsyncConnectionPool

from taskflow_worker.application.generate_report import GenerateTaskReport
from taskflow_worker.application.process_event import ProcessTaskEvent
from taskflow_worker.config import Settings, load_settings
from taskflow_worker.http.app import create_app
from taskflow_worker.infrastructure.exporters import EXPORTERS
from taskflow_worker.infrastructure.notifier import LogNotifier
from taskflow_worker.infrastructure.postgres import PostgresStore
from taskflow_worker.infrastructure.rabbitmq import TaskEventConsumer, Topology


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        entry = {
            "time": datetime.fromtimestamp(record.created, UTC).isoformat(),
            "level": record.levelname.lower(),
            "logger": record.name,
            "msg": record.getMessage(),
        }
        if record.exc_info:
            entry["error"] = self.formatException(record.exc_info)
        return json.dumps(entry)


def build_app(settings: Settings) -> FastAPI:
    pool = AsyncConnectionPool(settings.database.conninfo, max_size=10, open=False)
    store = PostgresStore(pool)
    consumer = TaskEventConsumer(
        settings.rabbitmq_url,
        ProcessTaskEvent(store, LogNotifier()),
        Topology(exchange=settings.exchange),
    )

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        await pool.open()
        # In the background, so /health answers while the broker is still down.
        consuming = asyncio.create_task(consumer.start())
        try:
            yield
        finally:
            consuming.cancel()
            await consumer.stop()
            await pool.close()

    async def is_ready() -> bool:
        return consumer.is_connected and await store.ping()

    return create_app(
        generate_report=GenerateTaskReport(store, lambda: datetime.now(UTC)),
        exporters=EXPORTERS,
        internal_token=settings.internal_token,
        is_ready=is_ready,
        lifespan=lifespan,
    )


def main() -> None:
    settings = load_settings()
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    logging.basicConfig(level=settings.log_level, handlers=[handler])

    uvicorn.run(
        build_app(settings),
        host="0.0.0.0",
        port=settings.http_port,
        log_config=None,
        access_log=False,
    )


if __name__ == "__main__":
    main()
