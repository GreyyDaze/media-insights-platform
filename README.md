# Media Insights Platform

Read-only analytical dashboard over public entertainment data, with
AI-assisted natural-language querying. See [docs/prd.md](./docs/prd.md) for the full
product spec and [docs/build-plan.md](./docs/build-plan.md) for the phased plan.

> **Status:** Phases 1–8 complete — data foundation, analytical SQL layer
> (8 materialized views), the read-only FastAPI service with Redis caching,
> the React + TypeScript dashboard (filters, KPIs, charts, virtualized table),
> real-data ingestion (Kaggle bulk seed + incremental TMDB API sync), and the
> grounded AI "Ask" pipeline (semantic layer + RAG over schema + structured
> output + guardrails + deterministic confidence).

## Repository layout

```
media-insights-platform/
├── pipeline/            # Python ETL + analytics package (insights_etl)
│   └── insights_etl/
├── backend/             # FastAPI service (insights_api) + Dockerfile
│   └── insights_api/
├── frontend/            # React + TypeScript dashboard (Vite) + vercel.json
│   └── src/
├── sql/
│   ├── ddl/             # Postgres base schema
│   └── mv/              # 8 analytical materialized views
├── docs/                # PRD, build plan, data model, SQL notes, setup guides
├── tests/               # pytest suite
├── .github/workflows/   # CI + per-service deploy pipelines
├── docker-compose.yml   # local dev: Postgres + Redis + API
├── Makefile             # local dev tasks
└── .env.example         # all configuration knobs
```

## Quick start

Step-by-step guides: **[local setup](./docs/local-setup.md)** ·
**[cloud setup](./docs/cloud-setup.md)**.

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

### Real data & incremental refresh

The pipeline runs on the real **TMDB** dataset, seeded once and kept fresh
incrementally:

- **Seed (bulk):** download [The Movies Dataset](https://www.kaggle.com/datasets/rounakbanik/the-movies-dataset)
  (`movies_metadata.csv`, `credits.csv`, `ratings.csv`) into `data/raw/`, then
  `make load-data`. The ~26M raw user ratings are rolled up to daily per-title
  averages (`ratings_daily`) in bounded memory.
- **Refresh (incremental):** `python -m insights_etl sync` asks TMDB for titles
  changed since the last run and upserts only those — idempotent, so re-running
  never duplicates rows. A cursor is stored in the `sync_state` table. Runs
  monthly via [`.github/workflows/etl.yml`](./.github/workflows/etl.yml).
- **Contract:** TMDB's `budget`/`revenue` of `0` means *unknown* and is stored as
  `NULL` so ROI maths stays correct.

> This product uses the TMDB API but is not endorsed or certified by TMDB.

## Analytical layer

Eight materialized views back the dashboard's analytical endpoints (median ROI
by genre, month-over-month growth, market share, seasonality, budget cohorts,
franchise vs standalone, top titles, director trajectories). Each SQL file
documents the technique it demonstrates; see
[docs/sql-notes.md](./docs/sql-notes.md).

```bash
python -m insights_etl mv          # build (drop + create) the views
python -m insights_etl refresh     # refresh in place
python -m insights_etl explain     # EXPLAIN ANALYZE each view
```

`query_view()` in `insights_etl.analytics` is the safe, parameterized access
path used by the API and tests (bound values + per-view column whitelist).

## API service

The FastAPI service exposes the analytical views, a health probe, and a
natural-language → SQL assistant. Every read goes through whitelisted,
parameterized SQL; answers from the assistant are validated (SELECT-only,
known tables/columns, enforced `LIMIT`, bounded subquery depth) before they run
in a read-only transaction. Responses are cached in Redis when available.

```bash
make setup                       # installs the package + dev + api extras
docker compose up -d postgres redis

make api                         # http://localhost:8000  (docs at /docs)

curl localhost:8000/api/health
curl localhost:8000/api/trends/seasonal
curl localhost:8000/api/top-items/titles?limit=5
curl -X POST localhost:8000/api/ask \
  -H 'Content-Type: application/json' \
  -d '{"question":"which genres have the best roi"}'
```

Without an LLM key the assistant falls back to a deterministic rule-based
generator; set `OPENAI_API_KEY` to use a hosted model instead. Configuration
lives in `.env` (`API_*`, `OPENAI_*`).

## Dashboard (frontend)

The React + TypeScript dashboard (Vite, TanStack Query, Recharts) renders the
API: KPI cards, a filter sidebar, four charts, and a virtualized top-titles
table. Filter state lives in `App` and is part of every query key, so changing a
filter refetches the visible panels. Charts below the fold mount — and only then
fetch — when scrolled into view (`IntersectionObserver`).

```bash
cd frontend
cp .env.example .env      # optional: point VITE_API_BASE_URL at another host
npm install
npm run dev               # http://localhost:5173  (API expected on :8000)

npm run test              # Vitest
npm run build             # type-check + production build
```

Note: `/api/overview`, the seasonality and budget-cohort views are global
aggregates, so their payload does not change with the genre/year filters (they
refetch for consistency); genre ROI, market share and the titles table are fully
cross-filtered.

### AI "Ask" panel

Type a plain-English question and the panel shows the generated **SQL** (read-only,
syntax-highlighted), a **chart chosen from the result shape** (line for temporal
x-axes, bar for categories, table otherwise), a **grounded summary**, the
**assumptions** the assistant made, and a **confidence badge** (high / medium /
low). Blocked queries render a rejection state with the validator's reason and
execute nothing. A governance notice states the guardrails: SELECT-only,
allow-listed tables/columns, enforced row limit, and a read-only transaction.

The LLM is a **translator and presenter, never the oracle** — the database
answers every question. A deterministic semantic layer resolves business terms
("best ROI", "low-budget") before the model sees them, retrieval adds only
relevant schema/glossary/examples (RAG over metadata, not the data), the model's
reply must be strict JSON, and the confidence score is computed from the query
itself. See [docs/ai-architecture.md](./docs/ai-architecture.md).

```bash
curl -X POST localhost:8000/api/ask \
  -H 'Content-Type: application/json' \
  -d '{"question":"which genres have the best roi"}'
```

Register the optional RAG backends with env vars (defaults are offline and free):
`NL2SQL_RAG_ENABLED`, `NL2SQL_RETRIEVAL_BACKEND` (`memory` | `pgvector`),
`NL2SQL_EMBEDDING_BACKEND` (`hashing` | `fastembed`), `NL2SQL_RETRIEVAL_K`.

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
make test     # backend unit tests (DB/API integration tests auto-skip)
make lint     # ruff

# Full backend suite incl. Postgres- and API-backed tests:
IT_DATABASE_URL="postgresql+psycopg2://insights:insights@localhost:5432/insights" \
  .venv/bin/python -m pytest

# Frontend:
make frontend-test   # Vitest
make frontend-build  # tsc + vite build
```
