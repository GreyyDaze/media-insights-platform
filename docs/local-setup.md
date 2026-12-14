# Local setup

Run the whole Media Insights Platform on your machine: PostgreSQL + Redis in
Docker, the Python ETL/API, and the React dashboard. No cloud accounts are
required — load data with the bundled deterministic synthetic dataset
(`--source synthetic`). The API itself requires `OPENAI_API_KEY` and a reachable
Redis, and fails fast at startup if either is missing.

- **Backend tests/API:** Python ≥ 3.11
- **Frontend:** Node ≥ 18 (Node 20+ recommended) and npm
- **Database/cache:** Docker (for Postgres + Redis)
- **Task runner:** GNU Make

## 1. Clone and install Python deps

```bash
git clone git@github.com:GreyyDaze/media-insights-platform.git
cd media-insights-platform

make setup          # creates .venv and installs the package + dev extras
```

`make setup` creates `.env` from `.env.example` if missing, makes `.venv`, and
installs the package + dev extras with `pip install -e ".[dev]"` (see
[`pyproject.toml`](../pyproject.toml)). Optional extras are installed separately:

```bash
make deps-gcp       # google-cloud-bigquery (only if you load to BigQuery)
make deps-kaggle    # kaggle (only if you download the real dataset)
```

## 2. Configure environment

```bash
cp .env.example .env
```

Every setting is documented in [`.env.example`](../.env.example). The defaults
work for local development:

```dotenv
DATABASE_URL=postgresql+psycopg2://insights:insights@localhost:5432/insights
REDIS_URL=redis://localhost:6379/0
API_CORS_ORIGINS=http://localhost:5173
OPENAI_API_KEY=            # required by the API; e.g. a Groq key for gpt-oss-120b
```

> `.env` is git-ignored — never commit it.

## 3. Start Postgres and Redis

```bash
make db-up                       # docker compose up -d postgres redis
```

This starts `insights-postgres` (`:5432`) and `insights-redis` (`:6379`) with
the credentials from [`docker-compose.yml`](../docker-compose.yml).

## 4. Load data

The pipeline is `extract → transform → load`. Nothing needs to be downloaded
for the synthetic path.

```bash
make load-data-synthetic
```

This generates 20,000 deterministic titles by default (override with
`SYNTHETIC_TITLES`, seeded by `SYNTHETIC_SEED`), applies
[`sql/ddl/postgres_schema.sql`](../sql/ddl/postgres_schema.sql), `COPY`s five
normalized tables, and builds the analytical materialized views.

**Using the real TMDB dataset instead** — either drop the Kaggle CSVs into
`data/raw/` (`movies_metadata.csv`, `credits.csv`, optional `ratings.csv`) or set
`KAGGLE_USERNAME`/`KAGGLE_KEY` in `.env`, then:

```bash
make deps-kaggle
make load-data            # ETL_SOURCE=auto: local CSVs if present, else Kaggle
```

Useful variants (the CLI is `python -m insights_etl …`):

```bash
.venv/bin/python -m insights_etl run --source synthetic --limit 2000
.venv/bin/python -m insights_etl run --target postgres --no-refresh-views
.venv/bin/python -m insights_etl mv        # (re)build the materialized views
.venv/bin/python -m insights_etl refresh   # refresh them in place
.venv/bin/python -m insights_etl explain   # EXPLAIN ANALYZE each view
```

**Incremental refresh from the TMDB API** (set `TMDB_API_KEY` in `.env` first):
fetches only titles changed since the stored cursor and upserts them, so it is
safe to re-run.

```bash
.venv/bin/python -m insights_etl sync
.venv/bin/python -m insights_etl sync --movie-id 11 --movie-id 22   # specific ids
```

Verify counts:

```bash
docker exec insights-postgres psql -U insights -d insights -c "SELECT count(*) FROM titles;"
```

## 5. Run the API

```bash
make api          # uvicorn insights_api.main:app on http://localhost:8000
```

Open documents at <http://localhost:8000/docs>, or try:

```bash
curl localhost:8000/api/health
curl localhost:8000/api/trends/seasonal
curl -X POST localhost:8000/api/ask \
  -H 'Content-Type: application/json' \
  -d '{"question":"which genres have the best roi"}'
```

The Ask assistant needs an LLM key: set `OPENAI_API_KEY` (and optionally
`OPENAI_BASE_URL` / `OPENAI_MODEL`) in `.env` -- e.g. a Groq key with
`OPENAI_BASE_URL=https://api.groq.com/openai/v1`. There is no rule-based
fallback; the analytics endpoints work without a key, Ask does not.

Run the API in Docker instead:

```bash
docker compose up --build api     # builds backend/Dockerfile, serves on :8000
```

## 6. Run the dashboard

```bash
cd frontend
cp .env.example .env              # VITE_API_BASE_URL defaults to http://localhost:8000
npm install
npm run dev                       # http://localhost:5173
```

The dev server expects the API at `VITE_API_BASE_URL` (default
`http://localhost:8000`). Filter state persists across the SPA pages; charts
below the fold fetch when scrolled into view.

## 7. Tests and lint

```bash
# Backend
make test        # unit tests (DB/API integration tests auto-skip)
make lint        # ruff

# Full backend suite, including Postgres- and API-backed tests:
IT_DATABASE_URL="postgresql+psycopg2://insights:insights@localhost:5432/insights" \
  .venv/bin/python -m pytest

# Frontend
make frontend-test    # Vitest
make frontend-build   # tsc + vite build
```

## 8. Optional: load to BigQuery locally

Set `GCP_PROJECT` (and `GCP_CREDENTIALS_FILE` **or**
`GOOGLE_APPLICATION_CREDENTIALS`) in `.env`, install the extra, then target
BigQuery:

```bash
make deps-gcp
.venv/bin/python -m insights_etl run --target bigquery
# or, to write to both Postgres and BigQuery:
.venv/bin/python -m insights_etl run --target both
```

Leave `GCP_PROJECT` empty to skip BigQuery entirely.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `ModuleNotFoundError: No module named 'psycopg'` | Use the `postgresql+psycopg2://` URL scheme (SQLAlchemy 2.1 maps bare `postgresql://` to psycopg v3). |
| `ModuleNotFoundError: google.cloud` | `make deps-gcp` (the BigQuery client is an optional extra). |
| API can't reach the DB | Confirm `make db-up` and that `DATABASE_URL` points at `localhost:5432`. |
| CORS errors in the browser | Add your dashboard origin to `API_CORS_ORIGINS` (comma-separated) and restart the API. |
| Redis unreachable | The API fails fast at startup if Redis is down -- start it with `docker compose up -d redis` (or point `REDIS_URL` at a reachable instance). |

Next: deploy the same stack to managed services (see the cloud-setup notes in
`docs/internal/`).
