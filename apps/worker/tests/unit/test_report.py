import csv
import json
from uuid import uuid4

from fakes import NOW
from taskflow_worker.application.generate_report import GenerateTaskReport
from taskflow_worker.domain.report import TaskMetrics, TaskReport
from taskflow_worker.infrastructure.exporters import EXPORTERS

METRICS = TaskMetrics(
    pending=1,
    in_progress=1,
    completed=1,
    average_resolution_seconds=90.04,
    last_event_at=NOW,
)


class FixedMetrics:
    async def metrics_for(self, owner_id):
        return METRICS


async def test_builds_the_report_from_the_stored_metrics():
    report = await GenerateTaskReport(FixedMetrics(), lambda: NOW).execute(uuid4())

    assert (report.total, report.completion_rate) == (3, 0.3333)
    assert report.average_resolution_seconds == 90.0


def test_an_empty_report_does_not_divide_by_zero():
    report = TaskReport.build(TaskMetrics(0, 0, 0, None, None), NOW)

    assert report.completion_rate == 0.0
    assert report.average_resolution_seconds is None


def test_json_export():
    body = json.loads(EXPORTERS["json"].export(TaskReport.build(METRICS, NOW)))

    assert body["totals"] == {"all": 3, "pending": 1, "inProgress": 1, "completed": 1}
    assert body["lastEventAt"] == "2026-01-01T10:00:00+00:00"


def test_csv_export():
    text = EXPORTERS["csv"].export(TaskReport.build(METRICS, NOW))

    rows = dict(csv.reader(text.splitlines()))
    assert rows["completed"] == "1"
    assert rows["average_resolution_seconds"] == "90.0"
