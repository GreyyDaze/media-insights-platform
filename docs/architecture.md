# Architecture

> **In one paragraph.** Media Insights Platform is a read-only analytical
> dashboard over a movie/TV catalogue. Data is ingested and cleaned by a
> pipeline, the analytics are precomputed in PostgreSQL, a FastAPI service
> exposes them (plus an AI question-answering feature), and a React dashboard
> presents them. This document explains the components, how a request travels
> through them, and the decisions behind them. Low-level details are in the
> technical reference at the end.

## What the product helps someone do

Entertainment teams use it to answer portfolio questions with evidence instead
of anecdotes:

- Which genres show stronger reported returns?
- Does spending more on a title buy a better return?
- Which release months look strongest?
- Which titles are credible, and how did a director's ratings evolve?

The numbers are aggregates over public catalogue data. Budget and revenue are
self-reported and sparse, so ROI is a return *among titles that report both* --
not a market-wide return (see [Limitations](../README.md#10-limitations)).

## System components

| Component | What it does | Where it lives |
|---|---|---|
| ETL pipeline | Reads catalogue data (CSV, Kaggle, TMDB API or synthetic), cleans it, loads PostgreSQL and optionally BigQuery | `pipeline/insights_etl/` |
| Analytical SQL layer | 8 materialized views that precompute the dashboard's metrics | `sql/mv/` |
| API service | Serves the views, the overview KPIs and the Ask assistant; caches and rate-limits | `backend/insights_api/` |
| NL→SQL assistant | Turns a question into guarded SQL, runs it read-only, summarizes the rows | `backend/insights_api/services/nl2sql/` |
| Dashboard | Filters, KPI hero, charts, titles table, Ask panel | `frontend/src/` |
| Cache / limiter | Redis for response caching and Ask rate limiting | Upstash (prod) |
| Warehouse (optional) | Full-grain raw data and dimensions | BigQuery |

## How a request travels

**Dashboard read**

1. The user changes a genre or year filter.
2. The filter state is written to the URL; TanStack Query derives a query key.
3. The frontend calls an `/api/...` endpoint.
4. FastAPI validates the parameters (typed, bounded).
5. `query_view()` binds the values as SQL parameters and whitelists the
   identifiers (table, columns, sort).
6. PostgreSQL returns rows from a materialized view.
7. The response is cached in Redis and rendered as a chart or table.

**Ask (AI)**

1. The user types a question.
2. The semantic layer resolves business terms; retrieval selects relevant
   metadata (schema, glossary, examples).
3. The LLM returns strict JSON: `{sql, assumptions[], chart_type}`.
4. The sqlglot validator enforces SELECT-only, allow-listed tables, columns and
   functions, a bounded LIMIT and a depth cap.
5. The query runs in a read-only transaction with a timeout.
6. A second LLM call summarizes only the returned rows.
7. Confidence is computed server-side from the query shape and result size.

More detail: [`ai-analytics.md`](./ai-analytics.md).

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
`/api/ask` is **rate-limited per client IP** because it calls an LLM.

## Database structure

The serving layer keeps a small normalized model:

- **Dimensions:** `titles`, `genres`, `credits`
- **Junction:** `title_genres`
- **Bookkeeping:** `sync_state` (incremental sync cursor)
- **Analytical views:** `mv_genre_roi`, `mv_revenue_growth`, `mv_top_titles`,
  `mv_market_share`, `mv_studio_segments`, `mv_seasonal`,
  `mv_director_trajectory`, `mv_budget_cohorts`

Full-grain rating history (`ratings_daily`) lives in BigQuery, not the serving
layer. Column details: [`data-pipeline.md`](./data-pipeline.md).

## Major design decisions

- **Precompute analytics in materialized views.** The dashboard needs
  interactive latency; the heavy aggregation happens at build/refresh time.
- **The LLM never states numbers.** It translates and presents; PostgreSQL is
  the source of truth for every figure.
- **Treat model output as untrusted input.** AST validation plus a read-only,
  time-bounded transaction.
- **Median alongside mean for ROI.** One micro-budget hit can move a mean by
  thousands of percent; the median shows the typical title.
- **Parameterized, whitelisted SQL everywhere.** No user value is ever
  interpolated into a query string.
- **Fail fast on required infrastructure.** Redis is required at startup, and
  response cache keys are versioned so a deployment cannot serve an old
  payload to new code.
- **Atomic loads.** A full reload and an incremental upsert each commit once,
  so readers never see a half-loaded table.

---

## Technical reference

### Repository layout

```
media-insights-platform/
├── pipeline/            # Python ETL + analytics package (insights_etl)
│   └── insights_etl/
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

### Runtime topology

- Frontend: static Vite build served by Vercel (SPA rewrites).
- API: FastAPI app (`insights_api.main:app`) on FastAPI Cloud.
- Database: PostgreSQL on Neon.
- Cache / limiter: Redis on Upstash.
- Warehouse (optional): BigQuery, loaded by the ETL only when `GCP_PROJECT` is
  set.
