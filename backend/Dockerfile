# syntax=docker/dockerfile:1
# Production image for the read-only FastAPI service.
FROM python:3.12-slim AS runtime

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

# Only what the service needs at runtime (no tests, no data).
COPY pyproject.toml README.md ./
COPY pipeline ./pipeline
COPY backend ./backend
COPY sql ./sql

RUN pip install --upgrade pip && pip install .

# Run as an unprivileged user.
RUN useradd --create-home --uid 10001 appuser
USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=3s --start-period=180s --retries=3 \
    CMD python -c "import urllib.request,sys; \
sys.exit(0 if urllib.request.urlopen('http://localhost:8000/api/health').status == 200 else 1)"

CMD ["uvicorn", "insights_api.main:app", "--host", "0.0.0.0", "--port", "8000"]
