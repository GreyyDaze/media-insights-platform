PY ?= python3
VENV := .venv
BIN := $(VENV)/bin

.PHONY: help setup db-up db-down load-data load-data-synthetic test lint clean

help:
	@echo "Targets:"
	@echo "  setup                 Create venv and install deps (editable + dev)"
	@echo "  db-up                 Start Postgres via docker compose"
	@echo "  db-down               Stop Postgres"
	@echo "  load-data             Run ETL using ETL_SOURCE from .env"
	@echo "  load-data-synthetic   Run ETL with the synthetic generator"
	@echo "  test                  Run the test suite"
	@echo "  lint                  Run ruff"
	@echo "  clean                 Remove caches and built artifacts"

setup:
	$(PY) -m venv $(VENV)
	$(BIN)/python -m pip install --upgrade pip
	$(BIN)/python -m pip install -e ".[dev]"

db-up:
	docker compose up -d postgres

db-down:
	docker compose down

load-data:
	$(BIN)/python -m insights_etl run

load-data-synthetic:
	ETL_SOURCE=synthetic $(BIN)/python -m insights_etl run

test:
	$(BIN)/python -m pytest

lint:
	$(BIN)/python -m ruff check pipeline tests

clean:
	rm -rf $(VENV) .pytest_cache .ruff_cache build dist
	find . -type d -name __pycache__ -prune -exec rm -rf {} +
