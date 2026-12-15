# 🎬 Media Insights Platform

Read-only analytical dashboard over ~26M entertainment-industry records, with
AI-assisted natural-language querying.

**Status:** data foundation, analytical SQL layer (8 materialized views),
read-only FastAPI service with Redis caching, React + TypeScript dashboard,
real-data ingestion (Kaggle bulk seed + incremental TMDB sync), and a grounded
AI "Ask" pipeline are all built and deployed.

---

## 1. Overview

Media Insights Platform turns a movie/TV catalogue into portfolio decisions:
which genres return capital, whether bigger budgets buy better returns, when to
release, and which titles are credible. It is built for entertainment
executives, analysts and producers who need evidence before a greenlight
decision -- and for anyone evaluating how a data-intensive product is
engineered end to end.

It ingests public catalogue data, models it in PostgreSQL, precomputes the
analytics in SQL, serves them through a typed read-only API, visualizes them in
a React dashboard, and lets analysts ask questions in plain English -- with the
database, never the model, as the source of truth.

## 2. Key Features

**Dashboard**
- KPI hero: total revenue, titles, average ROI, average rating, most-released genre
- Genre ROI explorer: per-genre median return over time, focus/pin comparison, peak markers
- Budget cohorts: return by studio-budget quartile (mean *and* median)
- Genre mix: each genre's share of the year's genre tags, stacked to 100%
- Seasonality: median ROI by release month
- Studio segments: multi-title studios vs small companies
- Top-titles table: Bayesian-weighted ranking, sortable, paginated
- Cross-filtering by genre and year range, shareable via URL

**API & data**
- 12 read-only endpoints over 8 analytical materialized views
- Redis response cache and per-IP rate limiting
- ETL: Kaggle bulk seed, incremental TMDB sync, optional BigQuery warehouse
- Full-grain data quality report (dedupe, referential integrity, contract enforcement)

**Ask AI**
- Natural language → SQL → real rows → grounded summary
- Semantic layer, RAG over metadata only, strict JSON output
- sqlglot guardrails, read-only execution, deterministic confidence badge

## 3. How It Works

```
extract ─► transform ─► load ─► materialized views ─► API ─► dashboard
                                                         └─► Ask (NL→SQL)
```

1. **Ingest** catalogue data from Kaggle (bulk) or TMDB (incremental), or the
   offline synthetic generator.
2. **Transform** into five normalized tables with a quality report.
3. **Load** into PostgreSQL (serving) and optionally BigQuery (warehouse).
4. **Precompute** 8 analytical views so the dashboard stays interactive.
5. **Serve** through FastAPI with caching, whitelisted parameterized SQL and a
   guarded NL→SQL assistant.
6. **Visualize** in React with filter state in the URL.

## 4. Architecture

React + TypeScript (Vite) on Vercel ─► FastAPI on FastAPI Cloud ─► PostgreSQL
(Neon) + Redis (Upstash), with an optional BigQuery warehouse fed by the ETL.

```
media-insights-platform/
├── pipeline/            # Python ETL + analytics package (insights_etl)
├── backend/             # FastAPI service (insights_api) + Dockerfile
│   └── insights_api/
│       └── services/nl2sql/   # semantic layer, RAG, generation, guardrails
├── frontend/            # React + TypeScript dashboard (Vite)
├── sql/
│   ├── ddl/             # Postgres base schema
│   └── mv/              # 8 analytical materialized views
├── docs/                # architecture, data pipeline, AI analytics, evaluation
├── tests/               # pytest suite
├── docker-compose.yml   # local dev: Postgres + Redis + API
└── Makefile             # local dev tasks
```

Full design, API surface, database structure and technical decisions:
[`docs/architecture.md`](docs/architecture.md).

## 5. Data Pipeline

- **Sources:** Kaggle Movies Dataset (bulk seed), TMDB API (incremental sync),
  synthetic generator (offline dev only -- never an automatic fallback).
- **Transform:** defensive parsing, dedupe, referential-integrity filtering, a
  canonical table contract and a quality report.
- **Load:** transactional `COPY` into Postgres; per-title upserts for sync;
  full-grain raw + dimensions to BigQuery when configured.
- **Analytics:** 8 materialized views covering window functions, CTEs,
  ordered-set aggregates, conditional aggregation, self-joins and `NTILE`,
  refreshed `CONCURRENTLY` so refreshes never block the dashboard.

Details: [`docs/data-pipeline.md`](docs/data-pipeline.md).

## 6. AI Analytics

Ask AI translates, never answers:

```
question → semantic layer → RAG (metadata only) → LLM (strict JSON)
        → sqlglot guardrails → read-only execution → grounded summary
        → deterministic confidence
```

- The model returns `{sql, assumptions[], chart_type}`; anything else is rejected.
- Every query must be a single SELECT over allow-listed tables/columns with
  allow-listed functions, a bounded LIMIT, and a depth cap.
- The summary prompt sees only the result rows.
- Confidence is computed server-side from query shape and result size.

Details: [`docs/ai-analytics.md`](docs/ai-analytics.md).

## 7. Installation and Usage

**Prerequisites:** Python ≥ 3.11, Node ≥ 18, Docker (Postgres + Redis), GNU Make.

```bash
# Backend
make setup                # .venv + deps (copies .env.example → .env if missing)
make db-up                # Postgres + Redis via Docker
make load-data-synthetic  # offline data + materialized views
make api                  # http://localhost:8000 (docs at /docs)

# Frontend
cd frontend
cp .env.example .env      # VITE_API_BASE_URL defaults to http://localhost:8000
npm install
npm run dev               # http://localhost:5173
```

**Configuration** lives in `.env` (see `.env.example`, every knob documented).
Key ones: `DATABASE_URL`, `REDIS_URL`, `OPENAI_API_KEY` (+ `OPENAI_BASE_URL`,
`OPENAI_MODEL` -- e.g. Groq's `gpt-oss-120b`), `TMDB_API_KEY`, `GCP_PROJECT`.
The analytics dashboard runs without an LLM key; Ask does not.

**Real data:** drop the Kaggle CSVs in `data/raw/` (or set Kaggle credentials)
and run `make load-data`; then `make sync` for incremental TMDB updates.

**Tests:** `make check` runs everything CI runs (lint, backend tests, frontend
tests and build).

## 8. Verification and Benchmarks

| Suite | Result |
|---|---|
| Backend unit tests | 122 passed |
| Backend integration tests (real Postgres) | 33 passed |
| Frontend tests (15 files) | 64 passed |

Data validation: 0 orphan rows, 0 out-of-range ratings, market shares sum to
100 per year, and every materialized-view aggregate re-checked against the base
tables. Query performance: all 8 views scan in 1-192 ms on the production
database; the API answers in ~1 s cold.

Reproduce with `make test`, `IT_DATABASE_URL=… pytest`,
`make frontend-test` and `python -m insights_etl explain`. Methodology and
numbers: [`docs/evaluation-and-benchmarks.md`](docs/evaluation-and-benchmarks.md).

## 9. Limitations and Roadmap

**Data**
- Budget and revenue are sparse and self-reported: only ~20% of titles report
  revenue, so ROI figures rest on a subset.
- ~4.4% of titles have no genre tag; 86 have no release year.
- No franchise/collection data -- studio size is used as an honest proxy.

**Analytics**
- "Market share" means share of genre tags, not revenue share.
- Means are outlier-driven; medians are shown alongside where it matters.
- Materialized views are snapshots: they are only as fresh as the last refresh.

**AI**
- Ask requires an external LLM key and adds latency/cost.
- Only pgvector + fastembed retrieval is supported; English questions.
- The model can still write semantically wrong SQL -- the guardrails constrain
  what it can touch, not what it means.

**Operations**
- Free-tier infrastructure: the Upstash database is deleted after 14 days of
  inactivity (it happened once -- restore or recreate), and Neon may cold-start.
- The API is public and read-only with no accounts; Ask is IP rate limited.

**Roadmap**
- Tests for the sync/upsert path; type checking for Python; pinned dependency
  lock; route-level code splitting; shared chart tooltip/theme tokens; an
  "Other genres" revenue-share chart.

## 10. License

No license file is included yet, so all rights are reserved by default. If you
intend to reuse this code, add a license (e.g. MIT) first -- open an issue or
contact the author to discuss.

---

Built with FastAPI · Python 3.12 · PostgreSQL · Redis · React 18 · TypeScript ·
Vite · TanStack Query · Recharts · Groq/OpenAI API · sqlglot · pgvector · Docker
· GitHub Actions · Vercel · FastAPI Cloud · BigQuery (optional).
