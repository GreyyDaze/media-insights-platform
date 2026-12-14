PY ?= python3
VENV := .venv
BIN := $(VENV)/bin
LOCAL_DATABASE_URL ?= postgresql+psycopg2://insights:insights@localhost:5432/insights

.PHONY: help setup deps-gcp deps-kaggle db-up db-down load-data load-data-local load-data-synthetic sync mv refresh explain api frontend frontend-test frontend-build test lint check clean

help:
	@echo "Targets:"
	@echo "  setup                 Create venv and install deps (editable + dev)"
	@echo "  deps-gcp              Install the optional BigQuery extra (google-cloud-bigquery)"
	@echo "  deps-kaggle           Install the optional Kaggle extra (kaggle)"
	@echo "  db-up                 Start Postgres + Redis via docker compose"
	@echo "  db-down               Stop Postgres + Redis"
	@echo "  load-data             Run ETL using ETL_SOURCE from .env"
	@echo "  load-data-local       Run ETL against local Docker Postgres only"
	@echo "  load-data-synthetic   Run ETL with the synthetic generator"
	@echo "  sync                  Incremental TMDB API sync (changed titles only)"
	@echo "  mv                    Build analytical materialized views"
	@echo "  refresh               Refresh analytical materialized views"
	@echo "  explain               EXPLAIN ANALYZE each analytical view"
	@echo "  api                   Run the FastAPI service (uvicorn, reload)"
	@echo "  frontend              Run the dashboard dev server (Vite)"
	@echo "  frontend-test         Run the frontend test suite (Vitest)"
	@echo "  frontend-build        Type-check and build the dashboard"
	@echo "  test                  Run the backend test suite"
	@echo "  lint                  Run ruff"
	@echo "  check                 Run everything CI runs (lint, tests, frontend)"
	@echo "  clean                 Remove caches and built artifacts"

setup:
	@test -f .env || cp .env.example .env
	$(PY) -m venv $(VENV)
	$(BIN)/python -m pip install --upgrade pip
	$(BIN)/python -m pip install -e ".[dev]"

deps-gcp:
	$(BIN)/python -m pip install -e ".[gcp]"

deps-kaggle:
	$(BIN)/python -m pip install -e ".[kaggle]"

db-up:
	docker compose up -d postgres redis

db-down:
	docker compose down

load-data:
	$(BIN)/python -m insights_etl run

load-data-local:
	DATABASE_URL="$(LOCAL_DATABASE_URL)" $(BIN)/python -m insights_etl run --target postgres

load-data-synthetic:
	ETL_SOURCE=synthetic $(BIN)/python -m insights_etl run

sync:
	$(BIN)/python -m insights_etl sync

mv:
	$(BIN)/python -m insights_etl mv

refresh:
	$(BIN)/python -m insights_etl refresh

explain:
	$(BIN)/python -m insights_etl explain

api:
	$(BIN)/uvicorn insights_api.main:app --host 0.0.0.0 --port 8000 --reload

frontend:
	cd frontend && npm run dev

frontend-test:
	cd frontend && npm run test

frontend-build:
	cd frontend && npm run build

test:
	$(BIN)/python -m pytest

lint:
	$(BIN)/python -m ruff check pipeline backend tests

# Everything CI runs, locally.
check: lint test frontend-test frontend-build

clean:
	rm -rf $(VENV) .pytest_cache .ruff_cache build dist insights_etl.egg-info frontend/dist
	find . -type d -name __pycache__ -prune -exec rm -rf {} +
