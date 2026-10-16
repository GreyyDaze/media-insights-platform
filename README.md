# Entertainment Insights Dashboard

Read-only analytical dashboard over public entertainment data, with
AI-assisted natural-language querying. See [prd.md](./prd.md) for the full
product spec and [build-plan.md](./build-plan.md) for the phased plan.

> **Status:** Phase 1 complete — data foundation (ETL into BigQuery + PostgreSQL).
> Backend, frontend, and AI layers land in later phases.

## Repository layout

```
entertainment-insights-dashboard/
├── pipeline/            # Python ETL package (extract → transform → load)
│   └── insights_etl/
├── sql/ddl/             # Postgres DDL
├── docs/                # data model + design notes
├── tests/               # pytest suite
├── docker-compose.yml   # local Postgres
├── Makefile             # setup / db-up / load-data / test / lint
└── .env.example         # all configuration knobs
```

## Quick start (Phase 1)

```bash
make setup                # create .venv and install the package + dev deps
make db-up                # start Postgres via Docker
cp .env.example .env      # optional: tweak settings

# Runs offline with a deterministic synthetic dataset (no Kaggle account needed)
make load-data-synthetic

# Or use the real dataset:
#   1. download TMDB CSVs into data/raw/  (or set Kaggle creds in .env)
#   2. make load-data
```

## How the pipeline works

```
extract  →  transform  →  load
```

- **extract** — pluggable. `auto` prefers local CSVs in `data/raw`, then a
  Kaggle download, then a deterministic synthetic generator. Raw data keeps its
  source shape (including JSON-encoded `genres`/`cast`/`crew`).
- **transform** — parses/validates into five normalized tables
  (`titles`, `genres`, `title_genres`, `credits`, `ratings_daily`), enforces
  the schema contract, and reports data-quality counts.
- **load** — PostgreSQL via the fast `COPY` protocol (always), BigQuery via
  `load_table_from_dataframe` (only when `GCP_PROJECT` is set).

## Configuration

All settings come from environment variables / `.env` — see
[`.env.example`](./.env.example). Nothing else reads `os.environ` directly.

## PostgreSQL

The loader applies [`sql/ddl/postgres_schema.sql`](./sql/ddl/postgres_schema.sql)
(idempotent) and truncates the target tables before each load, so runs are
repeatable.

```bash
docker exec insights-postgres psql -U insights -d insights -c \
  "SELECT count(*) FROM titles;"
```

## BigQuery (optional)

Set `GCP_PROJECT` (and either `GCP_CREDENTIALS_FILE` or
`GOOGLE_APPLICATION_CREDENTIALS`) and run with `--target bigquery` or
`--target both`. Install the extra: `pip install -e ".[gcp]"`.

## Tests & lint

```bash
make test     # offline unit tests
make lint     # ruff

# Opt-in Postgres integration test:
IT_DATABASE_URL="postgresql+psycopg2://insights:insights@localhost:5432/insights" \
  .venv/bin/python -m pytest tests/test_postgres_integration.py
```
