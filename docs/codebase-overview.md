I've read the codebase end to end. Here's the plain-English explanation, organized from the big picture down.

# What this project is


**Media Insights Platform** is a read-only analytics dashboard built on top of ~26 million entertainment-industry records (movies, cast/crew, user ratings). You can browse trends in charts, filter them, and — the headline feature — **ask questions in plain English** like *"which genres have the best ROI?"* and get back a validated SQL query, a chart, a written summary, and a confidence badge.


It's a portfolio project: the stated goal (in `docs/prd.md`) is to demonstrate data engineering, analytical SQL, a typed backend, a React frontend, and — most importantly — **how to wire an LLM into a product safely**.


---


# The big picture


```
Data sources ──► ETL pipeline ──► PostgreSQL (base tables + 8 materialized views)
                                        │
                                        ▼
                               FastAPI service (+ Redis cache)
                                        │
                                        ▼
                            React + TypeScript dashboard (Vite)
```


There are four main folders:


| Folder | What it is | Language |
|---|---|---|
| `pipeline/` | ETL + analytics package (`insights_etl`) | Python |
| `backend/` | FastAPI web service (`insights_api`) + AI module | Python |
| `sql/` | Postgres schema + 8 analytical views | SQL |
| `frontend/` | The dashboard | React/TypeScript |
| `docs/`, `tests/`, `.github/` | specs, tests, CI | — |


---


# 1. The ETL pipeline (`pipeline/insights_etl/`)


It follows the classic **extract → transform → load** pattern, and every stage is pluggable.


**Extract** (`extract/`) — several interchangeable sources selected by config (`factory.py`):
- `local_csv.py` — reads TMDB CSV files from `data/raw/`
- `kaggle.py` — downloads the Kaggle "The Movies Dataset" automatically
- `tmdb.py` — calls the live TMDB API for *incremental* updates (only changed titles)
- `synthetic.py` — generates fake but realistic data; only when explicitly selected (`--source synthetic`), never as an implicit fallback
- `ratings.py` — a special one: streams the 26M-row user-ratings file in chunks and rolls it up into daily per-title averages **without using much memory** (it keeps sums+counts, not raw rows).


**Transform** (`transform/normalize.py`) — cleans everything and outputs **5 normalized tables**: `titles`, `genres`, `title_genres` (junction), `credits`, `ratings_daily`. It's defensive (bad JSON is counted, not fatal), enforces referential integrity (no orphan credits), and forces an exact column/dtype contract defined in `schemas.py`. That `schemas.py` file is the single source of truth for the data shape.


**Load** (`load/`) — writes to **PostgreSQL** using the fast `COPY` protocol (always), and optionally **BigQuery** (`load_table_from_dataframe`, only if `GCP_PROJECT` is set). There are two modes: full reload (truncate + copy) and an incremental **upsert** keyed by primary key, so re-running a sync never creates duplicates.


**Incremental sync** (`sync.py`) — reads a cursor date from a `sync_state` table, asks TMDB for titles changed since then, pulls just those, and upserts them. It's idempotent, and runs monthly via `etl.yml` GitHub Action.


A nice touch: TMDB reports unknown budget/revenue as `0`. The pipeline converts `0` → `NULL`, because a fake `$0` would corrupt ROI math.


---


# 2. The SQL layer (`sql/`)


`sql/ddl/postgres_schema.sql` defines the 5 base tables + indexes + a `v_titles` convenience view (titles with genres as an array). It's idempotent (`CREATE TABLE IF NOT EXISTS`).


`sql/mv/` contains **8 materialized views** — pre-computed analytical results, so the dashboard is fast. Each one is chosen to demonstrate a real SQL skill:


| View | Technique |
|---|---|
| `mv_genre_roi` | median via `percentile_cont` + CTE + `RANK()` |
| `mv_revenue_growth` | `LAG()` + named `WINDOW` |
| `mv_top_titles` | CTE + `HAVING` + `ROW_NUMBER`/`RANK` |
| `mv_market_share` | `SUM() OVER (PARTITION BY year)` |
| `mv_franchise_vs_standalone` | CTE + self-join + conditional agg |
| `mv_seasonal` | date `extract` + `FILTER`/`CASE` |
| `mv_director_trajectory` | `ROW_NUMBER` + running window average |
| `mv_budget_cohorts` | `NTILE(4)` quartile cohorting |


The view registry lives in `pipeline/insights_etl/analytics/queries.py`, which also has the safe query runner `query_view()`. It **never** interpolates user values into SQL — values become bound parameters, and identifiers are whitelisted per view.


---


# 3. The backend API (`backend/insights_api/`)


A small, clean FastAPI app built around dependency injection. Resources (DB engine, cache, LLM client) are created once at startup (`main.py` lifespan) and fetched via `deps.py`.


**Endpoints** (`routers/`):
- `GET /api/health` — health check (DB + cache status)
- `GET /api/overview` — headline KPIs
- `GET /api/trends/*`, `/api/top-items/*`, `/api/drill-down/*` — one endpoint per materialized view
- `POST /api/ask` — the natural-language query feature


**Caching** (`cache.py`) uses Redis, but **degrades gracefully** to an in-process cache if Redis is down — so the app and the test suite never depend on Redis being up.


**Execution safety** (`db.py`): even though generated SQL is validated, every query still runs inside a `READ ONLY` transaction with a statement timeout. That's "defense in depth."


---


# 4. The AI feature — the star of the show


The core rule, repeated everywhere in the docs:


> **The LLM never answers the question. The database does.**
> The model is a *translator* (English→SQL) and a *presenter* (summarize real rows), never the oracle.


The pipeline (`services/nl2sql/pipeline.py`) has clear stages:


1. **Semantic layer** (`semantic.py`) — a glossary of ~20 business terms mapped to exact SQL meanings. *"low-budget" = budget < $10M*, *"best ROI" = revenue/NULLIF(budget,0)*. Each match becomes a user-visible **assumption**.
2. **Retrieval / RAG** (`documents.py`, `retrieval.py`, `embedding.py`) — retrieves relevant *metadata* only (schema, glossary, example question→SQL pairs), **never the raw data rows**. Default backend is in-memory + feature-hashing (offline, free); optional pgvector/fastembed for scale.
3. **Generation** (`client.py`, `generation.py`) — asks the model for **strict JSON** only (`{sql, assumptions, chart_type}`). Anything that doesn't match the Pydantic contract is rejected before running. An API key is required; the service refuses to start without one.
4. **Guardrails** (`validator.py`) — parses with `sqlglot` and enforces: exactly one statement, SELECT-only, no DDL/DML, tables and columns must be allow-listed, a `LIMIT` is injected, subquery depth is capped. This is the **trust boundary** — if it rejects, nothing executes.
5. **Execution** — the validated SQL runs read-only and returns real rows.
6. **Grounded summary** — the model sees *only the result rows* and is told "describe only what you see."
7. **Deterministic confidence** (`confidence.py`) — High/Medium/Low is computed from the **query's shape and result size**, not from the model's self-report, so the model can't grade itself.


So `DROP TABLE titles` gets a clean rejection and never touches the database. This whole pipeline is the project's answer to the JD requirement about "evaluating AI-generated output for security and data-governance risks."


---


# 5. The frontend (`frontend/src/`)


React 18 + TypeScript + Vite, using TanStack Query for data fetching and Recharts for charts.


- **`App.tsx`** holds the filter state (genres + year range) and routes between 4 pages: Overview, Composition, Titles, Ask AI.
- Filter state is part of every query key, so **changing a filter automatically refetches** every visible panel.
- **`LazySection.tsx`** uses `IntersectionObserver` so below-the-fold charts don't even mount (and don't fetch) until scrolled into view.
- 4 chart components (`components/charts/`): Genre ROI line, Market Share area, Seasonal Heatmap, Budget Cohort bar — plus a KPI row and a virtualized/sortable titles table.
- **`components/ask/`** is the chat UI: question input → SQL display (highlighted) → dynamic chart (chosen from the result shape by `lib/askChart.ts`) → grounded summary → confidence badge → assumptions → a governance notice. There's a dedicated **rejection state** for blocked queries.


---


# 6. Testing, CI/CD, deployment


- **Tests:** `tests/` (pytest, ~125 tests incl. integration), `frontend/src/**/*.test.tsx` (Vitest, ~40 tests). The AI pipeline is tested fully offline with a faked LLM client and in-memory retriever.
- **CI** (`.github/workflows/`): `ci.yml` runs lint → test → typecheck → build; `api.yml` builds the Docker image and smoke-tests `/api/health`; `web.yml` deploys the frontend to Vercel; `etl.yml` runs the monthly data sync.
- **Local dev:** `docker-compose.yml` runs Postgres + Redis + API. `Makefile` wraps all common tasks (`make setup`, `make load-data-synthetic`, `make api`, `make test`).
- **Cloud** (per `docs/cloud-setup.md`): Neon (Postgres), Upstash (Redis), FastAPI Cloud (API), Vercel (frontend), Groq (LLM). No code changes needed — just env vars.


---


# 7. The narrative thread of the project


The docs (`prd.md`, `build-plan.md`, `ai-architecture.md`) show this was built as a targeted portfolio piece. The README has an unusual section — **"AI Tools in My Development Process"** — documenting what the author *accepted* from AI (scaffolding, TanStack Query patterns) and what they **rejected and why** (never let the model state numbers, never execute model SQL without a guardrail, never let the model self-report confidence). That "what I rejected" section is deliberately the highest-signal part.


---


**In one sentence:** it's an end-to-end data product — messy real-world data goes in through a robust ETL, gets pre-aggregated into 8 analytical SQL views, is served safely by a FastAPI+Redis backend, is explored through a React dashboard, and can be queried in natural language through an LLM pipeline whose defining principle is that **the database, not the model, is the source of truth.**


Want me to go deeper on any specific area — the SQL views, the AI guardrails, or the frontend data flow?
