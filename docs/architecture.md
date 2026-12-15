# Architecture

System design, components, API surface, database structure and the technical
decisions behind them.

## Purpose

Media Insights Platform is a read-only analytical dashboard over a movie/TV
catalogue, built to support entertainment-industry portfolio decisions: which
genres return capital, whether bigger budgets buy better returns, when to
release, and which titles are credible. An AI copilot ("Ask") lets analysts
query the data in plain English.

## System diagram (production)

```
┌──────────────────────────────────────────────────────────────────┐
│                 FRONTEND (Vercel)  React + TypeScript + Vite     │
│  filter sidebar · KPI cards · charts · top-titles table · Ask AI  │
└──────────────────────────────┬───────────────────────────────────┘
                               │ REST (JSON), TanStack Query
┌──────────────────────────────▼───────────────────────────────────┐
│                BACKEND (FastAPI, FastAPI Cloud)                  │
│  /api/overview   /api/trends/*   /api/top-items/*                 │
│  /api/drill-down/*   /api/ask   /api/health   /api/coverage       │
│                                                                  │
│   ┌───────────┐   ┌───────────────────────────────┐              │
│   │  Redis    │   │  AI module (NL → SQL)         │              │
│   │  (cache,  │   │  semantic layer · RAG         │              │
│   │  rate     │   │  strict JSON · sqlglot guard  │              │
│   │  limit)   │   │  read-only execution          │              │
│   └───────────┘   └───────────────────────────────┘              │
└──────────────────────────────┬───────────────────────────────────┘
                               │ SQL (parameterized, read-only)
┌──────────────────────────────▼───────────────────────────────────┐
│            PostgreSQL (Neon)  ·  BigQuery mirror (optional)      │
│   base tables + 8 analytical materialized views                  │
└──────────────────────────────▲───────────────────────────────────┘
                               │ ETL: extract → transform → load
┌──────────────────────────────┴───────────────────────────────────┐
│        pipeline/ (insights_etl)  ·  Kaggle bulk seed + TMDB sync │
└──────────────────────────────────────────────────────────────────┘
```

Locally the same services run in Docker (Postgres + Redis), with the API on
uvicorn and the dashboard on Vite.

## Repository layout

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
│                        # (docs/internal/ = local-only planning notes)
├── tests/               # pytest suite
├── docker-compose.yml   # local dev: Postgres + Redis + API
└── Makefile             # local dev tasks
```

## Components

| Component | Location | Responsibility |
|---|---|---|
| ETL package | `pipeline/insights_etl/` | Extract (CSV/Kaggle/TMDB/synthetic), normalize, load to Postgres and/or BigQuery, build and refresh views |
| SQL layer | `sql/ddl/`, `sql/mv/` | Base schema and the 8 analytical materialized views |
| API service | `backend/insights_api/` | Read-only analytics endpoints, caching, rate limiting, the Ask pipeline |
| NL→SQL module | `backend/insights_api/services/nl2sql/` | Semantic layer, retrieval, generation, validation, confidence |
| Dashboard | `frontend/src/` | Filters, KPI hero, charts, titles table, Ask panel |
| Cache / limiter | Redis (Upstash) | Response cache and the Ask rate limiter |
| Warehouse | BigQuery (optional) | Full-grain raw data + dimensions for deep questions |

## Request flows

**Dashboard read:** filter change → React state/URL → TanStack Query key →
`GET /api/...` → cache lookup → `query_view()` (parameterized, whitelisted) →
materialized view → JSON `{columns, rows, row_count}` → chart/table.

**Ask:** question → semantic layer → RAG over metadata → LLM (strict JSON) →
sqlglot validator → read-only execution → grounded summary → deterministic
confidence badge.

## API surface

| Endpoint | Backs |
|---|---|
| `GET /api/overview` | KPI hero (titles, revenue, rating, ROI, top genre) with genre/year filters |
| `GET /api/coverage` | Earliest/latest release year |
| `GET /api/overview/budget-cohorts` | Budget quartile chart |
| `GET /api/overview/studio-segments` | Studio-size segments |
| `GET /api/trends/genre-roi` | Genre ROI explorer |
| `GET /api/trends/revenue-growth` | Monthly revenue growth per genre |
| `GET /api/trends/market-share` | Genre mix per year |
| `GET /api/trends/seasonal` | Seasonality grid |
| `GET /api/top-items/titles` | Top titles table |
| `GET /api/drill-down/director` | Director career trajectory |
| `POST /api/ask` | Natural-language question → SQL → rows → summary |
| `GET /api/health` | Liveness of DB and cache |

The API is **publicly accessible and read-only** (no endpoint modifies data);
`/api/ask` is **rate-limited per client IP** because it calls an LLM and can
scan the BigQuery warehouse.

## Database structure

Serving layer (Postgres):

- **Dimensions:** `titles`, `genres`, `credits`
- **Junction:** `title_genres` (PK `title_id, genre_id`)
- **Bookkeeping:** `sync_state` (incremental sync cursor)
- **Analytical views:** `mv_genre_roi`, `mv_revenue_growth`, `mv_top_titles`,
  `mv_market_share`, `mv_studio_segments`, `mv_seasonal`,
  `mv_director_trajectory`, `mv_budget_cohorts`

`ratings_daily` (full-grain rating history) lives in BigQuery, not the serving
layer. Details: `docs/data-pipeline.md`; schema: `sql/ddl/postgres_schema.sql`.

## Technical decisions

- **Precompute analytics in materialized views** rather than aggregating on
  every request: the dashboard needs interactive latency over millions of rows.
- **The LLM never states numbers.** It translates (English → SQL) and presents
  (summarizes real rows); the database is the source of truth.
- **Untrusted model output.** Every generated query passes a sqlglot AST guard
  (SELECT-only, allow-listed tables/columns/functions, LIMIT injected, depth
  cap) and runs in a read-only transaction with a statement timeout.
- **Median over mean for ROI.** The mean is dominated by micro-budget outliers
  (one genre-year has a mean of 1,700,001× vs a median of 2.28×); both are
  exposed where they tell different stories.
- **Parameterized, whitelisted SQL everywhere.** `query_view()` binds values
  and restricts identifiers to a per-view registry; the overview SQL only
  interpolates static fragments.
- **Redis is required at startup**, so the service fails fast instead of
  silently degrading. Cache keys are versioned so a deployment cannot serve an
  old payload to new code.
- **One transaction per load.** A full reload (truncate + COPY) and an
  incremental upsert commit atomically, so readers never see a half-loaded
  table.
