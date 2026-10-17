# Cloud setup

Deploy the Media Insights Platform to managed services:

| Layer | Service | Notes |
| --- | --- | --- |
| Postgres (analytical store) | **Neon** | serverless Postgres, SSL required |
| Redis (response cache) | **Upstash** | serverless Redis (`rediss://`) |
| API | **FastAPI Cloud** | runs the FastAPI app from `[tool.fastapi].entrypoint` |
| Frontend | **Vercel** | Vite static build + SPA rewrites |
| LLM (NL→SQL) | **Groq** | OpenAI-compatible endpoint |
| Data warehouse (optional) | **Google BigQuery** | sandbox tier, no billing required |

The app itself needs no code changes — only environment variables and the two
deploy commands. Everything below assumes you can run the ETL from your machine
against the cloud Postgres.

> Rule of thumb: **build the data first, then the API, then the frontend**, and
> set CORS last (it needs the final frontend URL).

## 0. Prerequisites

- Accounts: Neon, Upstash, FastAPI Cloud, Vercel, (optional) Google Cloud + Groq.
- CLIs (log in to each):

```bash
pipx install fastapi-cloud-cli   # provides the `fastapi cloud` command (no billing/credit card)
npm i -g vercel                  # Vercel CLI
brew install gh                  # optional: GitHub CLI for the repo/CI
# gcloud: https://cloud.google.com/sdk/docs/install   (optional, for BigQuery)
```

- A local clone with dependencies installed (`make setup`) so you can run the
  ETL against the cloud database.

## 1. Postgres — Neon

1. Create a Neon project and copy the connection string.
2. Convert it to the SQLAlchemy **psycopg2** scheme and require SSL:

```dotenv
DATABASE_URL=postgresql+psycopg2://<user>:<password>@<host>/<db>?sslmode=require
```

> Bare `postgresql://` maps to psycopg **v3** in SQLAlchemy 2.1 and fails with
> `No module named 'psycopg'`. Always use `postgresql+psycopg2://`. Drop any
> `channel_binding` parameter if present.

## 2. Cache — Upstash

Create a Redis database and copy its TLS URL:

```dotenv
REDIS_URL=rediss://default:<token>@<host>:<port>
CACHE_ENABLED=true
CACHE_TTL_SECONDS=300
```

The API degrades gracefully to an in-process cache if Redis is unreachable, so
this step is optional but recommended.

## 3. LLM — Groq (optional)

Groq is OpenAI-compatible. Create an API key and point the assistant at it:

```dotenv
OPENAI_API_KEY=<groq-key>
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_MODEL=openai/gpt-oss-120b
```

Leave `OPENAI_API_KEY` blank to use the offline rule-based generator.

## 4. Load the data into cloud Postgres

From your local clone, temporarily point `DATABASE_URL` at Neon and run the
pipeline (Postgres only — the API reads Postgres):

```bash
export DATABASE_URL="postgresql+psycopg2://<user>:<password>@<host>/<db>?sslmode=require"

.venv/bin/python -m insights_etl run --source synthetic --target postgres
# or the real dataset:
#   make deps-kaggle && .venv/bin/python -m insights_etl run --target postgres
```

This applies [`sql/ddl/postgres_schema.sql`](../sql/ddl/postgres_schema.sql),
loads the five normalized tables, and builds the materialized views. Re-run
`python -m insights_etl mv` any time the views change.

## 5. API — FastAPI Cloud

The repo is already prepared for FastAPI Cloud:

- API runtime deps (`fastapi[standard]`, `redis`, `sqlglot`, `httpx`) are in the
  base `dependencies` of [`pyproject.toml`](../pyproject.toml) — **no `api`
  extra is needed** at build time.
- `[tool.fastapi] entrypoint = "insights_api.main:app"` tells the platform how
  to boot the app.
- [`.fastapicloudignore`](../.fastapicloudignore) keeps `.git`, `.venv`, caches,
  `data`, `frontend`, `dist`, and `.env` out of the upload.

Create the app and deploy (run from the repo root):

```bash
fastapi cloud login
fastapi cloud apps create media-insights-platform-backend   # links this directory
fastapi cloud deploy
```

Set the runtime environment (repeat `env set` per variable; add `--secret` for
credentials; use `--no-redeploy` to batch changes):

```bash
fastapi cloud env set DATABASE_URL "postgresql+psycopg2://…?sslmode=require" --secret
fastapi cloud env set REDIS_URL "rediss://…" --secret
fastapi cloud env set OPENAI_API_KEY "<groq-key>" --secret
fastapi cloud env set OPENAI_BASE_URL "https://api.groq.com/openai/v1"
fastapi cloud env set OPENAI_MODEL "openai/gpt-oss-120b"
fastapi cloud env set CACHE_ENABLED "true"
fastapi cloud env set CACHE_TTL_SECONDS "300"
fastapi cloud env set API_CORS_ORIGINS "https://<your-frontend>.vercel.app"
```

> `API_CORS_ORIGINS` accepts a plain comma-separated string (the app splits it).
> It is parsed with `NoDecode`, so do **not** wrap it in JSON quotes.

Deploys expose a URL like `https://<app>.fastapicloud.dev`. Verify:

```bash
curl https://<app>.fastapicloud.dev/api/health
# {"status":"ok","version":"0.1.0","database":true,"cache":"redis"}
```

## 6. Frontend — Vercel

```bash
cd frontend
vercel login
vercel link                       # link/create the "media-insights-platform" project

vercel env add VITE_API_BASE_URL production
#   → https://<app>.fastapicloud.dev

vercel --prod
```

[`frontend/vercel.json`](../frontend/vercel.json) builds with `npm ci &&
npm run build`, serves `dist`, and rewrites all paths to `/index.html` so the
SPA routes (`/composition`, `/titles`, `/ask`, …) resolve on refresh.

Record the production URL, then make sure the API allows it:

```bash
fastapi cloud env set API_CORS_ORIGINS "https://<your-frontend>.vercel.app"
```

## 7. Verify end to end

```bash
# API
curl https://<app>.fastapicloud.dev/api/health
curl https://<app>.fastapicloud.dev/api/trends/seasonal
curl -X POST https://<app>.fastapicloud.dev/api/ask \
  -H 'Content-Type: application/json' \
  -d '{"question":"which genres have the best roi"}'

# Frontend (should all return 200)
curl -o /dev/null -w "%{http_code}\n" https://<your-frontend>.vercel.app
curl -o /dev/null -w "%{http_code}\n" https://<your-frontend>.vercel.app/ask
```

Open the site, change a filter, and confirm the browser devtools show the API
request succeeding with no CORS errors.

## 8. Optional — BigQuery warehouse

BigQuery only stores a copy of the normalized tables (the API reads Postgres),
so this is optional. The sandbox tier needs no credit card.

```bash
gcloud auth login
gcloud config set project <project-id>
bq mk --dataset --location=US <project-id>:media_insights

make deps-gcp
GCP_PROJECT=<project-id> GCP_DATASET=media_insights \
  .venv/bin/python -m insights_etl run --target bigquery
```

Use `--target both` to write Postgres and BigQuery in one pass.

## 9. CI/CD

[`.github/workflows/`](../.github/workflows) runs lint/tests for `ci.yml`. The
web and ETL workflows build the frontend and run the pipeline. Note
`api.yml` still targets Cloud Run — FastAPI Cloud deploys are done from the CLI
above (or wire it into a workflow with the FastAPI Cloud CLI).

## Configuration reference

| Variable | Used by | Example |
| --- | --- | --- |
| `DATABASE_URL` | ETL + API | `postgresql+psycopg2://…?sslmode=require` |
| `REDIS_URL` | API cache | `rediss://…` |
| `CACHE_ENABLED` / `CACHE_TTL_SECONDS` | API cache | `true` / `300` |
| `API_CORS_ORIGINS` | API CORS | `https://<frontend>.vercel.app` |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL` | NL→SQL | Groq key + `https://api.groq.com/openai/v1` |
| `SQL_MAX_ROWS` / `SQL_MAX_SUBQUERY_DEPTH` / `SQL_STATEMENT_TIMEOUT_MS` | NL→SQL guardrails | `1000` / `2` / `10000` |
| `GCP_PROJECT` / `GCP_DATASET` / `GCP_CREDENTIALS_FILE` | BigQuery load | `<project>` / `media_insights` / key path |
| `TMDB_API_KEY` | Incremental sync | TMDB API key (CI secret `TMDB_API_KEY`) |
| `VITE_API_BASE_URL` | Frontend build | `https://<app>.fastapicloud.dev` |

> Rotate any credential you paste into a terminal or share in chat. Store
> secrets with `--secret` (FastAPI Cloud) and Vercel/CI secrets — never in git.

See also: [local-setup.md](./local-setup.md) for the local workflow.
