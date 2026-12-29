"""Internal HTTP interface: only the API is meant to call it."""

import hmac
from collections.abc import Awaitable, Callable, Mapping
from typing import Annotated, Any
from uuid import UUID

from fastapi import Depends, FastAPI, Header, HTTPException, Response

from taskflow_worker.application.generate_report import GenerateTaskReport
from taskflow_worker.application.ports import ReportExporter


def create_app(
    *,
    generate_report: GenerateTaskReport,
    exporters: Mapping[str, ReportExporter],
    internal_token: str,
    is_ready: Callable[[], Awaitable[bool]],
    **fastapi_options: Any,
) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, **fastapi_options)

    def authorize(x_internal_token: Annotated[str, Header()] = "") -> None:
        # The private network is the first barrier; this is the second one.
        if not hmac.compare_digest(x_internal_token.encode(), internal_token.encode()):
            raise HTTPException(401, "invalid internal token")

    @app.get("/health")
    async def health(response: Response) -> dict[str, str]:
        if await is_ready():
            return {"status": "ok"}
        response.status_code = 503
        return {"status": "unavailable"}

    @app.get("/reports/tasks", dependencies=[Depends(authorize)])
    async def task_report(owner_id: UUID, format: str = "json") -> Response:
        exporter = exporters.get(format)
        if exporter is None:
            raise HTTPException(400, f"unknown format: {format}")
        report = await generate_report.execute(owner_id)
        return Response(exporter.export(report), media_type=exporter.content_type)

    return app
