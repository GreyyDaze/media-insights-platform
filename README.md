# 🎬 Media Insights Platform

An analytical dashboard that helps entertainment teams decide **which genres,
budget ranges and release months show stronger reported returns** -- with an AI
copilot that answers questions in plain English, backed by the database rather
than the model.

[Live app](https://media-insights-platform.vercel.app) ·
[Demo video](https://jumpshare.com/share/G84LhGUHIHbdOWVBL1ZE) ·
[API docs](https://media-insights-platform-backend.fastapicloud.dev/docs) ·
[Source](https://github.com/GreyyDaze/media-insights-platform)

---

## 1. Overview

Streaming and studio teams sit on huge catalogues but still argue from
anecdotes: *"horror is hot"*, *"big budgets always win"*. This platform turns the
catalogue into evidence: which genres show stronger reported returns, whether
spending more buys a better return, which months produce the best returns, and
which titles are credible.

Every number can be examined: the SQL is in the repo, the test suite re-checks the views against the base tables, and the AI shows the SQL it ran and the assumptions it made.

**What decisions it supports**

- Where to put the next production budget (genre + budget band).
- When to release (seasonality of return).
- Whether a studio's size actually predicts performance.
- Quick due diligence on a title, director or genre before a meeting.

## 2. Demo

**Walkthrough video:** [Watch the engineering demo](https://jumpshare.com/share/G84LhGUHIHbdOWVBL1ZE) — an 8-scene story covering the data problem, the engineering decisions, and the evidence behind them.

The live app: **[media-insights-platform.vercel.app](https://media-insights-platform.vercel.app)**

![Overview dashboard](docs/screenshots/overview.png)

*Overview: total revenue, titles, average ROI, the most-released genre, and the
genre ROI explorer with per-genre medians and focus chips.*

![Composition page](docs/screenshots/composition.png)

*Composition: genre mix per year, budget cohorts, and seasonality.*

![Ask AI panel](docs/screenshots/ask.png)

*Ask AI: a real answer with the confidence level, the chart and the assumptions
the assistant made.*

Try the main workflows:

1. Open the app -- the KPI hero summarizes the latest five years.
2. Pick a genre or a year range -- the filter-aware panels refetch and the URL
   updates so the view is shareable.
3. Scroll -- the genre ROI explorer lets you pin genres and shows each one's peak.
4. Ask a question in the **Ask** tab, e.g. *"which genres have the best roi"* --
   you get the SQL it ran, the rows, a summary and a confidence badge. Ask
   something unsafe (*"drop the titles table"*) and it is rejected cleanly.

## 3. Features

**Analytics dashboard**
- Headline KPIs (revenue, titles, average ROI, rating, leading genre)
- Genre ROI over time, with median returns and peak markers
- Budget cohorts -- does spending more buy a better return?
- Genre mix and release seasonality
- Top-rated titles, ranked overall and within each genre
- Director career trajectories
- Filters by genre and year, shareable via URL

**Natural-language analytics**
- Ask in plain English; get SQL, rows, a summary and a confidence level
- AI-generated summaries are based on database query results. SQL validation
  and read-only execution restrict what queries can access and execute
- Unsafe or malformed queries are rejected before they reach the database

**Data and API**
- Read-only API, parameterized and allow-listed SQL, read-only transactions
- Redis caching and per-client rate limiting
- ETL with a data-quality report, incremental TMDB sync, optional BigQuery
- CI runs the unit and integration suites against a real Postgres

## 4. How It Works

1. **Ingest** public catalogue data (Kaggle bulk seed, monthly TMDB updates,
   or an offline synthetic set).
2. **Clean and model** it into a small normalized schema, with a quality report.
3. **Precompute** the analytics in SQL so the dashboard stays interactive.
4. **Serve** them through a read-only API with caching.
5. **Show** them in a React dashboard -- and let **Ask** translate a question
   into guarded SQL, run it, and summarize the real rows.

## 5. Architecture

The platform uses a layered architecture that separates data ingestion,
analytical processing, API access and presentation.

```
                    DATA SOURCES
        Kaggle Movies Dataset · TMDB API · synthetic
                        │
                        ▼
                 ETL PIPELINE
        Extract · Transform · Validate
        (dedupe, referential integrity,
         canonical contract, quality report)
                        │
                        ▼
                   PostgreSQL
        Normalized tables: titles, genres,
        title_genres, credits, sync_state
                        │
                        ▼
             ANALYTICAL SQL LAYER
              8 Materialized Views
        (ROI, budget cohorts, seasonality,
         genre mix, rankings, studio segments)
                        │
                        ▼
┌─────────────────────────────────────────┐
│              FASTAPI BACKEND            │
│                                         │
│  Analytics API        Ask AI            │
│  Parameterized SQL    NL → SQL           │
│  Redis cache          SQL guardrails     │
│  Read-only txn        Read-only execution│
│                       pgvector RAG      │
└────────────────────┬────────────────────┘
                     │ REST API (JSON)
                     ▼
┌─────────────────────────────────────────┐
│           REACT + TYPESCRIPT            │
│                                         │
│  KPI Dashboard · Charts · Filters (URL) │
│  Genre Analysis · Top Titles · Ask AI    │
└─────────────────────────────────────────┘

Optional: BigQuery warehouse for full-grain raw data and dimensions.
```

**How the layers interact**

- **Frontend:** the dashboard calls the API through TanStack Query; filter
  state (genre, year range) lives in the URL, so every panel's query key -- and
  every shared link -- reflects exactly what is on screen.
- **Backend:** FastAPI validates query parameters (typed, bounded), then
  `query_view()` binds values as parameters and restricts identifiers to a
  per-view whitelist. Responses pass through the Redis cache; Ask runs the
  guarded NL→SQL pipeline in a read-only transaction.
- **Database:** PostgreSQL stores the normalized tables; the 8 materialized
  views precompute the analytics so requests are simple scans; Redis caches
  responses and the Ask rate-limit counters.
- **Data pipeline:** the Kaggle seed loads the catalogue in bulk, the monthly
  TMDB sync upserts only changed titles, and the views are refreshed
  concurrently afterwards.
- **AI pipeline:** question → semantic layer → metadata retrieval → LLM
  (strict JSON) → sqlglot guardrails → read-only execution → grounded summary
  → deterministic confidence.

**Deployment**

| Component | Technology | Hosting |
|---|---|---|
| Frontend | React, TypeScript, Vite | Vercel |
| Backend | Python, FastAPI | FastAPI Cloud |
| Database | PostgreSQL | Neon |
| Cache | Redis | Upstash |
| Warehouse | BigQuery | Google Cloud |

For implementation details, database structure, API endpoints, request flows
and technical decisions, see [`docs/architecture.md`](docs/architecture.md).

## 6. Data Pipeline

Sources: the Kaggle Movies Dataset (bulk), the TMDB API (incremental sync), and
a deterministic synthetic generator for offline work. Data is cleaned,
deduplicated and loaded transactionally, then 8 analytical views are built and
refreshed concurrently.

Budget and revenue are self-reported and sparse (~20% of titles report
revenue), so ROI aggregates cover only titles that report both figures; ratings
are TMDB audience scores. The dashboard repeats these caveats next to the
numbers.

Schema tables, sync mechanics, data-quality rules and the views:
[`docs/data-pipeline.md`](docs/data-pipeline.md).

## 7. AI Analytics

The rule: **the LLM never answers the question -- the database does.** The model
translates English to SQL and summarizes the rows it receives; everything
around it is deterministic (semantic layer, metadata retrieval, strict JSON,
sqlglot guardrails, read-only execution, server-computed confidence).

A real captured request:

> **Question:** Which release month has the highest median ROI?

```sql
SELECT month, median_roi
FROM mv_seasonal
ORDER BY median_roi DESC NULLS LAST
LIMIT 1
```

| month | median_roi |
|---:|---:|
| 6 (June) | 2.362 |

**Confidence: Low** (several assumptions were needed), with the assumptions
shown to the user -- e.g. *"roi" = revenue divided by budget, free or unknown
budgets left out* and *"release month" = the month column of the seasonal
aggregation*. The summary is written from this row only: *"June shows the
highest typical return, about 2.36 times the budget."*

Note that the confidence badge is honest: this is a single-row answer built on
an aggregation with many assumptions, so it is marked Low even though the SQL
is correct. A wrong interpretation would be visible in the returned SQL and
assumptions before you trust the summary.

Workflow, security controls and guardrails:
[`docs/ai-analytics.md`](docs/ai-analytics.md).

## 8. Installation and Usage

**Prerequisites:** Python ≥ 3.11, Node ≥ 18, Docker (Postgres + Redis), GNU Make.

```bash
# Backend
make setup                # .venv + deps (.env created from .env.example)
make db-up                # Postgres + Redis via Docker
make load-data-synthetic  # offline data + materialized views
make api                  # http://localhost:8000  (docs at /docs)

# Frontend
cd frontend
cp .env.example .env      # VITE_API_BASE_URL defaults to http://localhost:8000
npm install
npm run dev               # http://localhost:5173
```

Configuration lives in `.env` (every knob is documented in `.env.example`).
Key ones: `DATABASE_URL`, `REDIS_URL`, `OPENAI_API_KEY` (+ `OPENAI_BASE_URL`,
`OPENAI_MODEL` -- e.g. Groq's `gpt-oss-120b`), `TMDB_API_KEY`, `GCP_PROJECT`.
The analytics dashboard runs without an LLM key; Ask does not.

**Real data:** put the Kaggle CSVs in `data/raw/` (or set Kaggle credentials)
and run `make load-data`; then `make sync` for incremental TMDB updates.
**Everything CI runs:** `make check`.

## 9. Verification and Benchmarks

What was measured, where, and under what conditions:

| Measurement | Value | Conditions |
|---|---|---|
| Backend unit tests | 122 passed | `pytest`, no database needed |
| Backend integration tests | 33 passed | against `postgres:16`, real loader + views + HTTP API |
| Frontend tests | 64 passed (15 files) | Vitest / jsdom |
| Database execution time | 1-192 ms per view | `EXPLAIN ANALYZE` on the production database (55,997 titles, 1.8M credits, Neon); this is per-view SQL time, e.g. seasonality 1.3 ms vs director trajectory 191.6 ms |
| API response -- uncached | 1.34 s | FastAPI Cloud, single request to `/api/trends/seasonal` |
| API response -- Redis-cached | 0.30 s | two repeats of the identical request (0.302 s, 0.299 s) |
| Ask round-trip | 2.2 s warm; 10.3 s first call | includes the LLM call (Groq, `openai/gpt-oss-120b`); varies with provider latency |

These are **single observations, not statistically repeated benchmarks** --
enough to show the order of magnitude and the cache effect, not to promise a
performance SLA.

A passing test count is not a benchmark by itself: the integration suite
exercises the loader, the materialized-view SQL and the HTTP layer against a
real database, not mocks.

Data validation: 0 orphan rows, 0 out-of-range ratings, market shares sum to
100 per year, and every view aggregate was re-checked against the base tables
independently.

Reproduce: `make test`, `IT_DATABASE_URL=… pytest`, `make frontend-test`,
`python -m insights_etl explain`. Full methodology:
[`docs/evaluation-and-benchmarks.md`](docs/evaluation-and-benchmarks.md).

## 10. Limitations

- **Data coverage:** Budget and revenue figures are incomplete and
  self-reported. Only ~20% of titles report revenue, and 4.4% have no genre
  information.
- **Analytics:** ROI reflects titles with reported budget and revenue, not the
  entire catalogue. Genre mix represents the share of genre tags, not revenue
  share. Extreme outliers can affect averages, so median values are also
  provided.
- **Data freshness:** Analytical views are refreshed on a schedule and do not
  reflect every source change immediately.
- **AI accuracy:** Generated SQL can misinterpret a question even when it passes
  validation. Guardrails restrict query access and execution, but do not
  guarantee correct interpretation. An external LLM API key is required.

---

Built with FastAPI · Python 3.12 · PostgreSQL · Redis · React 18 · TypeScript ·
Vite · TanStack Query · Recharts · Groq/OpenAI API · sqlglot · pgvector · Docker
· GitHub Actions · Vercel · FastAPI Cloud · BigQuery (optional).
