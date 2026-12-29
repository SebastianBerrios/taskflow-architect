# syntax=docker/dockerfile:1
FROM python:3.13-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app

FROM base AS build
COPY pyproject.toml ./
COPY src ./src
RUN pip wheel --wheel-dir /wheels .

# Used by compose.test.yaml; never deployed.
FROM base AS test
COPY . .
COPY --from=contracts . /contracts
ENV CONTRACTS_DIR=/contracts
RUN pip install -e ".[dev]"
CMD ["sh", "-c", "ruff check . && mypy && pytest tests/unit tests/integration"]

FROM base AS runtime
RUN --mount=type=bind,from=build,source=/wheels,target=/wheels \
    pip install --no-index --find-links=/wheels taskflow-worker
COPY alembic.ini ./
COPY migrations ./migrations
# Certificate authority of Amazon RDS, needed to verify TLS in production.
ADD --chmod=0444 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /etc/ssl/certs/rds-global-bundle.pem
RUN useradd --system --uid 10001 --no-create-home worker
USER worker
EXPOSE 8000
CMD ["python", "-m", "taskflow_worker"]
