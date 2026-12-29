"""Report formats. Adding one means writing a class and registering it here."""

import csv
import io
import json
from datetime import datetime

from taskflow_worker.application.ports import ReportExporter
from taskflow_worker.domain.report import TaskReport


def _iso(moment: datetime | None) -> str | None:
    return None if moment is None else moment.isoformat()


class JsonReportExporter:
    content_type = "application/json"

    def export(self, report: TaskReport) -> str:
        return json.dumps(
            {
                "generatedAt": _iso(report.generated_at),
                "totals": {
                    "all": report.total,
                    "pending": report.pending,
                    "inProgress": report.in_progress,
                    "completed": report.completed,
                },
                "completionRate": report.completion_rate,
                "averageResolutionSeconds": report.average_resolution_seconds,
                "lastEventAt": _iso(report.last_event_at),
            }
        )


class CsvReportExporter:
    content_type = "text/csv; charset=utf-8"

    def export(self, report: TaskReport) -> str:
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["metric", "value"])
        writer.writerows(
            [
                ["generated_at", _iso(report.generated_at)],
                ["total", report.total],
                ["pending", report.pending],
                ["in_progress", report.in_progress],
                ["completed", report.completed],
                ["completion_rate", report.completion_rate],
                ["average_resolution_seconds", report.average_resolution_seconds],
                ["last_event_at", _iso(report.last_event_at)],
            ]
        )
        return output.getvalue()


EXPORTERS: dict[str, ReportExporter] = {
    "json": JsonReportExporter(),
    "csv": CsvReportExporter(),
}
