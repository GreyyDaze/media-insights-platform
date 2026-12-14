# 🎬 Media Insights Platform

Read-only analytical dashboard over ~26M entertainment-industry records, with
AI-assisted natural-language querying. Architecture, data-model, AI-design and
setup docs live in `docs/`; internal planning notes stay local in
`docs/internal/` (git-ignored).

> **Status:** Phases 1–8 complete — data foundation, the analytical SQL layer
> (8 materialized views), a read-only FastAPI service with Redis caching, a
> React + TypeScript dashboard (filters, KPIs, charts, virtualized table),
> real-data ingestion (Kaggle bulk seed + incremental TMDB sync), and the
> grounded AI "Ask" pipeline (semantic layer + RAG over schema + structured
> output + guardrails + deterministic confidence).
>
> Definition-of-done verification and the demo walkthrough script live in the
> local `docs/` folder.

## Why I Built This

I built this to demonstrate data-intensive, full-stack engineering with an
AI-enabled workflow end to end: ingest millions of records, model and pre-compute
the analytics in SQL, serve them through a typed API, visualize them in React —
and wire an LLM into the product *safely*, with the database as the source of
truth rather than the model.

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                          FRONTEND (Vercel)                       │
│                 React 18 + TypeScript + Vite                     │
│                                                                  │
│   ┌──────────┐   ┌───────────────┐   ┌──────────────────────────┐│
│   │ Filter   │   │ Charts        │   │ AI "Ask" panel           ││
│   │ sidebar  │   │ (Recharts)    │   │ SQL · chart · summary ·  ││
│   │          │   │ + KPI cards   │   │ assumptions · confidence ││
│   └──────────┘   └───────────────┘   └──────────────────────────┘│
└───────────────────────────────┬──────────────────────────────────┘
                                │ REST (JSON), TanStack Query
┌───────────────────────────────▼──────────────────────────────────┐
│                     BACKEND (FastAPI, FastAPI Cloud)             │
│                                                                  │
│  /api/overview     cached KPI summary                            │
│  /api/trends/*     time-series aggregations                      │
│  /api/top-items/*  ranked lists with filters                     │
│  /api/drill-down/* per-entity detail                             │
│  /api/ask          NL → SQL → rows → summary (grounded)          │
│  /api/health       healthcheck                                   │
│                                                                  │
│   ┌───────────┐   ┌───────────────────────────┐                  │
│   │  Redis    │   │  AI module (NL → SQL)     │                  │
│   │  (cache)  │   │  · semantic layer         │                  │
│   │           │   │  · RAG over schema only   │                  │
│   │           │   │  · strict-JSON contract   │                  │
│   │           │   │  · sqlglot guardrails     │                  │
│   │           │   │  · read-only execution    │                  │
│   │           │   │  · deterministic confidence│                 │
│   └───────────┘   └───────────────────────────┘                  │
└───────────────────────────────┬──────────────────────────────────┘
                                │ SQL (parameterized, read-only)
┌───────────────────────────────▼──────────────────────────────────┐
│            PostgreSQL (Neon)  ·  BigQuery mirror (optional)      │
│   base tables + 8 analytical materialized views                  │
└───────────────────────────────▲──────────────────────────────────┘
                                │ ETL: extract → transform → load
┌───────────────────────────────┴──────────────────────────────────┐
│        pipeline/ (insights_etl)  ·  Kaggle bulk seed + TMDB sync │
└──────────────────────────────────────────────────────────────────┘
```

## Tech Stack

FastAPI · Python 3.12 · PostgreSQL · Redis · React 18 · TypeScript · Vite ·
TanStack Query · Recharts · Groq/OpenAI API · sqlglot · pgvector · Docker ·
GitHub Actions · Vercel · FastAPI Cloud · BigQuery (optional).

## Repository layout

```
media-insights-platform/
├── pipeline/            # Python ETL + analytics package (insights_etl)
│   └── insights_etl/
├── backend/             # FastAPI service (insights_api) + Dockerfile
│   └── insights_api/
│       └── services/nl2sql/   # semantic layer, RAG, generation, guardrails
├── frontend/            # React + TypeScript dashboard (Vite) + vercel.json
│   └── src/
├── sql/
│   ├── ddl/             # Postgres base schema
│   └── mv/              # 8 analytical materialized views
├── docs/                # architecture, data model, AI design, setup guides
│                        # (docs/internal/ = local-only planning notes)
├── tests/               # pytest suite
├── .github/workflows/   # CI + per-service build/deploy pipelines
├── docker-compose.yml   # local dev: Postgres + Redis + API
├── Makefile             # local dev tasks
└── .env.example         # all configuration knobs
```

## Analytical SQL Examples

The dashboard is backed by **8 materialized views** (see `sql/mv/`; SQL notes
live in the local `docs/` folder). Three of the best:

**1 — Median ROI per genre/year** (`sql/mv/01_genre_roi.sql`) — *ordered-set
aggregate (`percentile_cont`/median) + CTE + window `RANK`.* Median resists the
blockbuster outliers that would distort a mean:

```sql
WITH title_roi AS (
    SELECT t.release_year, g.name AS genre,
           t.revenue::numeric / NULLIF(t.budget, 0) AS roi
    FROM titles t
    JOIN title_genres tg ON tg.title_id = t.title_id
    JOIN genres g        ON g.genre_id = tg.genre_id
    WHERE t.budget > 0 AND t.revenue > 0 AND t.release_year IS NOT NULL
)
SELECT genre, release_year, count(*) AS title_count,
       (percentile_cont(0.5) WITHIN GROUP (ORDER BY roi))::numeric AS median_roi,
       rank() OVER (PARTITION BY release_year ORDER BY median_roi DESC) AS roi_rank
FROM title_roi
GROUP BY genre, release_year
HAVING count(*) >= 5;
```

**2 — Month-over-month revenue growth by genre** (`sql/mv/02_revenue_growth.sql`)
— *`LAG()` window function + named `WINDOW` clause.* Shows growth without a
self-join:

```sql
SELECT genre, month, revenue,
       lag(revenue) OVER w AS prev_revenue,
       round((revenue - lag(revenue) OVER w) / NULLIF(lag(revenue) OVER w, 0) * 100, 2)
           AS mom_growth_pct
FROM monthly
WINDOW w AS (PARTITION BY genre ORDER BY month);
```

**3 — Top titles with a minimum-vote threshold** (`sql/mv/03_top_titles.sql`) —
*CTE + `HAVING` + two window ranks.* Blends rating quality with popularity so a
5-vote fluke can't top the chart:

```sql
row_number() OVER (PARTITION BY e.genre ORDER BY e.rating DESC, e.vote_count DESC)
    AS rank_in_genre,
rank() OVER (ORDER BY e.rating DESC, e.vote_count DESC) AS global_rank
FROM eligible e
JOIN well_populated_genres w ON w.genre = e.genre;   -- HAVING count(*) >= 20
```

Together the eight views cover window functions (`LAG`, `RANK`, `ROW_NUMBER`,
running `AVG`), CTEs, ordered-set aggregates, partitioned aggregates, conditional
aggregation (`FILTER`/`CASE`), self-joins, date functions, `HAVING`, and `NTILE`.

## How the pipeline works

```
extract  →  transform  →  load
```

- **extract** — pluggable. `auto` prefers local CSVs in `data/raw`, then a Kaggle
  download, and otherwise **raises** — pass `--source synthetic` for the
  deterministic generator explicitly. Raw data keeps its source shape (including
  JSON-encoded `genres`/`cast`/`crew`).
- **transform** — parses/validates into clean tables (`titles`, `genres`,
  `title_genres`, `credits`), enforces the schema contract, and reports
  data-quality counts.
- **load** — **two tiers**. PostgreSQL (the serving layer, via the fast `COPY`
  protocol) gets the small curated tables. BigQuery (the warehouse, when
  `GCP_PROJECT` is set) gets the *full grain*: the raw source files
  (`raw_movies`, `raw_credits`, `raw_keywords`, `raw_links`, `raw_ratings`) plus
  the clean dimensions.

### Real data & incremental refresh

- **Seed (bulk):** download [The Movies Dataset](https://www.kaggle.com/datasets/rounakbanik/the-movies-dataset)
  into `data/raw/`, then `make load-data`. The ~26M raw user ratings land in
  BigQuery as `raw_ratings` (per-user grain); the serving layer never holds them.
- **Refresh (incremental):** `python -m insights_etl sync` asks TMDB for titles
  changed since the last run and upserts only those — idempotent. A cursor lives
  in the `sync_state` table. Runs monthly via
  [`.github/workflows/etl.yml`](./.github/workflows/etl.yml).
- **Contract:** TMDB's `budget`/`revenue` of `0` means *unknown* and is stored as
  `NULL` so ROI maths stays correct.

> This product uses the TMDB API but is not endorsed or certified by TMDB.

## API service

The FastAPI service exposes the analytical views, a health probe, and the
natural-language → SQL assistant. Every read goes through whitelisted,
parameterized SQL. Answers from the assistant are validated (SELECT-only, known
tables/columns, enforced `LIMIT`, bounded subquery depth) before they run in a
read-only transaction. Responses are cached in Redis when available.

```bash
make setup
docker compose up -d postgres redis
make api                         # http://localhost:8000  (docs at /docs)

curl localhost:8000/api/health
curl -X POST localhost:8000/api/ask \
  -H 'Content-Type: application/json' \
  -d '{"question":"which genres have the best roi"}'
```

Without an LLM key the Ask panel cannot answer (the API needs `OPENAI_API_KEY`);
the analytics dashboard itself runs without one. Set `OPENAI_API_KEY` (and
`OPENAI_BASE_URL` for an OpenAI-compatible provider such as Groq) to enable Ask.

## Dashboard (frontend)

React + TypeScript (Vite, TanStack Query, Recharts): KPI cards, a filter sidebar,
four charts, and a virtualized top-titles table. Filter state lives in `App` and
is part of every query key, so changing a filter refetches the visible panels.
Charts below the fold mount — and only then fetch — when scrolled into view
(`IntersectionObserver`).

```bash
cd frontend
cp .env.example .env
npm install
npm run dev               # http://localhost:5173  (API expected on :8000)
npm run test              # Vitest
npm run build             # type-check + production build
```

## AI Query Feature — How It Works & How It's Guarded

The rule: **the LLM never answers the question — the database does.** The model
is a *translator* (English → SQL) and a *presenter* (summarize real rows), never
the oracle. A wrong number in a greenlight decision is a business-ending event,
so everything around the probabilistic model is deterministic.

```
question
  │
  ▼
[1] Semantic layer   resolve business terms → technical definitions
  │                  ("low-budget"=budget<$10M, "best ROI"=revenue/NULLIF(budget,0))
  ▼
[2] Retrieval (RAG)  fetch relevant schema + glossary + few-shot Q&A pairs
  │                  from the metadata store — NOT the raw data rows
  ▼
[3] LLM              structured output ONLY (strict JSON):
  │                  { sql, assumptions[], chart_type } — non-conforming → rejected
  ▼
[4] Guardrails       sqlglot AST: SELECT-only, tables/columns exist, LIMIT injected,
  │                  depth cap, read-only txn — last line of defense
  ▼
[5] Database         the source of truth executes the query and returns real rows
  │
  ▼
[6] Grounded summary LLM sees ONLY the result set: "describe only what you see,
                     do not infer beyond it" → cannot invent numbers
  │
  ▼
[7] Confidence       computed from the QUERY (server-side rules), never the model
```

**What gets rejected — and never reaches the database:**

| Input | Stage that blocks it | Result |
|---|---|---|
| `DROP TABLE titles` | [4] guardrail (non-SELECT) | clean rejection, nothing executed |
| `SELECT * FROM nonexistent_table` | [4] guardrail (unknown table/column) | clean rejection |
| Model reply that isn't strict JSON / missing `sql` | [3] contract | rejected before validation |
| `DELETE`/`UPDATE`/multi-statement (incl. via `;`) | [4] guardrail (single SELECT only) | clean rejection |
| Unbounded query | [4] guardrail injects `LIMIT` | runs bounded |

The confidence badge is **deterministic** — computed from query shape and result
size (simple non-empty aggregation → high; joins/wide projections/validator
edits → medium; empty result/ambiguous terms/multiple assumptions → low) — so the
model cannot grade itself. (AI-architecture notes live in the local `docs/` folder.)

RAG uses **pgvector** (in the serving Postgres) with **fastembed** embeddings;
the corpus is indexed into `nl2sql_documents` at startup. Env vars:
`NL2SQL_RAG_ENABLED`, `NL2SQL_RETRIEVAL_BACKEND=pgvector`,
`NL2SQL_EMBEDDING_BACKEND=fastembed`, `NL2SQL_RETRIEVAL_K`.

## 🤖 AI Tools in My Development Process

This section documents how I used AI tools while building this project — and,
more importantly, how I reviewed and corrected their output.

### Tools Used
- **opencode** (agentic coding CLI) for scaffolding, refactors, and tests
- **Groq / OpenAI-compatible API** for the NL→SQL feature itself (`gpt-oss-120b`)

### What I Accepted from AI
- **FastAPI dependency-injection scaffold** (`get_engine`, `get_retriever`,
  `get_llm_client`) — correct as generated, and made the pipeline testable
  offline by swapping fakes. Saved a lot of boilerplate.
- **Frontend data-fetching pattern** — TanStack Query keys derived from filter
  state plus an `IntersectionObserver` viewport loader. Correct after naming
  tweaks, and exactly the "scalable data visualization" behaviour I wanted.
- **Recharts config** for the line/bar/table switch driven by the result shape.

### What I Rejected from AI and Why
- **"Let the model return the final answer."** Rejected outright. The model
  only *translates* and *summarizes*; the database is the source of truth. Letting
  the LLM state numbers is how hallucinated figures reach a decision.
- **Executing the model's SQL directly.** Rejected. Every generated query passes a
  `sqlglot` AST guard (SELECT-only, allow-listed tables/columns, injected `LIMIT`,
  depth cap) and runs in a read-only transaction — the model's output is treated
  as untrusted input, like any user request.
- **A self-reported confidence score.** Rejected. Asking the model how confident it
  is produces a plausible-looking number with no basis. I replaced it with
  deterministic server-side rules over query shape and result size.
- **An AI-suggested window/aggregation that partitioned the ROI ranking only by
  genre** (dropping `release_year`). It would have silently mis-ranked genres
  across years. Rejected; the view partitions by year and computes the median with
  `percentile_cont` per genre-year (see `sql/mv/01_genre_roi.sql`).
- **Embedding the full movies dataset for RAG.** Rejected — expensive, slow, and
  a data-governance smell. The retriever indexes *metadata only* (schema,
  glossary, example Q&A), never the data rows.
- **An in-memory + feature-hashing fallback for RAG.** Rejected as the default:
  it hid the production path and added a second code path with no product value.
  `pgvector` + `fastembed` are now the only, required path — indexed into the
  serving Postgres at startup, with no silent fallback.
- **Untyped response parsing** (`Any` / `dict`). Rejected; the model reply is
  parsed into a strict Pydantic `GeneratedQuery` model, and anything that doesn't
  conform is rejected before execution.

### My Review Protocol
1. Never let generated SQL run without the AST guardrail and a read-only txn.
2. Every AI-generated backend behavior gets a pytest before commit.
3. Type-check everything on the frontend (`tsc --noEmit`) — AI output is often
   loosely typed.
4. Treat model output as untrusted input at every boundary.

## How to Run

```bash
make setup                # create .venv, install package + dev deps
make db-up                # start Postgres + Redis via Docker
cp .env.example .env
make load-data-synthetic  # offline; or `make load-data` for the real dataset
docker compose up         # Postgres + Redis + API  →  API on :8000/docs

cd frontend && npm install && npm run dev   # dashboard on :5173
```

Step-by-step local and cloud setup guides live in `docs/`.

## PostgreSQL

The loader applies [`sql/ddl/postgres_schema.sql`](./sql/ddl/postgres_schema.sql)
(idempotent) and truncates target tables before each load, so runs are repeatable.

```bash
docker exec insights-postgres psql -U insights -d insights -c "SELECT count(*) FROM titles;"
```

## BigQuery (the warehouse)

Set `GCP_PROJECT` (and either `GCP_CREDENTIALS_FILE` or
`GOOGLE_APPLICATION_CREDENTIALS`) and run with `--target bigquery` or
`--target both`. `google-cloud-bigquery` is a base dependency.

BigQuery holds the full grain Postgres deliberately drops — the raw source
files plus clean dimensions. The Ask pipeline uses it for deep questions: the
API routes a question to the warehouse when it needs per-user rating behaviour,
keywords, or long-horizon history, and to Postgres otherwise. The API reads
`BIGQUERY_PROJECT`/`BIGQUERY_DATASET` (blank = Postgres-only).

Because Ask calls an LLM and can scan the warehouse, it is rate limited per
client IP with a Redis fixed-window counter (`ASK_RATE_LIMIT_PER_MINUTE`,
default 10; over the limit returns `429` + `Retry-After`). The limiter fails
open if Redis is unreachable so it cannot take the API down.

## Tests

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
