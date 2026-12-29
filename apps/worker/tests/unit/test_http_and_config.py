from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from fakes import NOW
from taskflow_worker.application.generate_report import GenerateTaskReport
from taskflow_worker.config import ConfigurationError, load_settings
from taskflow_worker.domain.report import TaskMetrics
from taskflow_worker.http.app import create_app
from taskflow_worker.infrastructure.exporters import EXPORTERS


class NoTasks:
    async def metrics_for(self, owner_id):
        return TaskMetrics(0, 0, 0, None, None)


def client(ready: bool = True) -> TestClient:
    async def is_ready() -> bool:
        return ready

    return TestClient(
        create_app(
            generate_report=GenerateTaskReport(NoTasks(), lambda: NOW),
            exporters=EXPORTERS,
            internal_token="secret",
            is_ready=is_ready,
        )
    )


def get_report(headers: dict[str, str], **params: str):
    return client().get(
        "/reports/tasks", params={"owner_id": str(uuid4()), **params}, headers=headers
    )


@pytest.mark.parametrize("headers", [{}, {"X-Internal-Token": "wrong"}])
def test_the_report_requires_the_internal_token(headers):
    assert get_report(headers).status_code == 401


def test_serves_each_registered_format():
    headers = {"X-Internal-Token": "secret"}

    assert get_report(headers).headers["content-type"] == "application/json"
    assert (
        get_report(headers, format="csv").headers["content-type"].startswith("text/csv")
    )
    assert get_report(headers, format="xml").status_code == 400


def test_health_reflects_readiness():
    assert client(ready=True).get("/health").status_code == 200
    assert client(ready=False).get("/health").status_code == 503


def test_configuration_lists_every_problem():
    with pytest.raises(ConfigurationError) as error:
        load_settings({"DB_PORT": "abc"})

    assert "DB_HOST is required" in str(error.value)
    assert "INTERNAL_TOKEN is required" in str(error.value)
    assert "DB_PORT must be" in str(error.value)


def test_secrets_can_come_from_files(tmp_path):
    (tmp_path / "password").write_text("p@ss/word\n", encoding="utf-8")
    env = {
        "DB_HOST": "db",
        "DB_NAME": "analytics",
        "DB_USER": "worker",
        "DB_PASSWORD_FILE": str(tmp_path / "password"),
        "RABBITMQ_HOST": "mq",
        "RABBITMQ_USER": "taskflow",
        "RABBITMQ_PASSWORD_FILE": str(tmp_path / "password"),
        "INTERNAL_TOKEN": "t",
    }

    settings = load_settings(env)

    assert settings.database.password == "p@ss/word"
    assert settings.rabbitmq_url == "amqp://taskflow:p%40ss%2Fword@mq:5672/"
