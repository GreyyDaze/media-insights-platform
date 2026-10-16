# syntax=docker/dockerfile:1
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

COPY pyproject.toml README.md ./
COPY pipeline ./pipeline
COPY backend ./backend
COPY sql ./sql

RUN pip install --upgrade pip && pip install -e ".[api]"

EXPOSE 8000

CMD ["uvicorn", "insights_api.main:app", "--host", "0.0.0.0", "--port", "8000"]
