# 🎬 Media Insights Platform

An analytical dashboard that helps entertainment teams decide **which genres,
budget ranges and release months show stronger reported returns** -- with an AI
copilot that answers questions in plain English, backed by the database rather
than the model.

[Live app](https://media-insights-platform.vercel.app) ·
[API docs](https://media-insights-platform-backend.fastapicloud.dev/docs) ·
[Source](https://github.com/GreyyDaze/media-insights-platform)

---

## 1. Overview

Streaming and studio teams sit on huge catalogues but still argue from
anecdotes: *"horror is hot"*, *"big budgets always win"*. This platform turns the
catalogue into evidence: which genres show stronger reported returns, whether
spending more buys a better return, which months produce the best returns, and
which titles are credible.

**What decisions it supports**

- Where to put the next production budget (genre + budget band).
- When to release (seasonality of return).
- Whether a studio's size actually predicts performance.
- Quick due diligence on a title, director or genre before a meeting.

**Who benefits from this project**

- **Industry users** -- executives, analysts, producers and development teams
  evaluating entertainment portfolios.
- **Technical reviewers** -- founders, hiring managers and engineers assessing
  the architecture, data engineering and AI implementation
  (start with [`docs/architecture.md`](docs/architecture.md)).

> **Read this before interpreting any ROI number:** budget and revenue are
> self-reported and often missing. Only ~20% of titles report revenue, so ROI
> means *"return among titles that report both figures"*, not a return for the
> whole catalogue. Ratings are TMDB audience scores. The dashboard shows these
> caveats next to the numbers.

## 2. Demo

The live app: **[media-insights-platform.vercel.app](https://media-insights-platform.vercel.app)**

![Overview dashboard](docs/screenshots/overview.png)

*Overview: total revenue, titles, average ROI, the most-released genre, and the
genre ROI explorer with per-genre medians and focus chips.*

![Composition page](docs/screenshots/composition.png)

*Composition: genre mix per year, budget cohorts, and seasonality.*

Try the main workflows:

1. Open the app -- the KPI hero summarizes the latest five years.
2. Pick a genre or a year range -- the filter-aware panels refetch and the URL
   updates so the view is shareable.
3. Scroll -- the genre ROI explorer lets you pin genres and shows each one's peak.
4. Ask a question in the **Ask** tab, e.g. *"which genres have the best roi"* --
   you get the SQL it ran, the rows, a summary and a confidence badge. Ask
   something unsafe (*"drop the titles table"*) and it is rejected cleanly.

## 3. Features

**Dashboard**
- Headline KPIs (revenue, titles, average ROI, rating, leading genre)
- Genre ROI over time, with median returns and peak markers
- Budget cohorts -- does spending more buy a better return?
- Genre mix and release seasonality
- Top-rated titles, ranked overall and within each genre
- Director career trajectories
- Filters by genre and year, shareable via URL

**Ask AI**
- Ask in plain English; get SQL, rows, a summary and a confidence level
- Answers are always grounded in real query results -- the model never states
  a number it did not read from the database
- Unsafe or malformed queries are rejected before they reach the database

**Platform**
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

React + TypeScript on Vercel talking to a FastAPI service on FastAPI Cloud,
with PostgreSQL (Neon) + Redis (Upstash) behind it and an optional BigQuery
warehouse fed by the ETL.

```
frontend (React) ──REST──► API (FastAPI) ──SQL──► PostgreSQL + Redis
                                              ▲
                               ETL pipeline ──┘  (Kaggle / TMDB / synthetic)
```

Full design, API surface, database structure, directory tree and technical
decisions: [`docs/architecture.md`](docs/architecture.md).

**Deployment:** Frontend hosted on Vercel, API on FastAPI Cloud, PostgreSQL on
Neon, and Redis on Upstash. Cold starts may occur.

## 6. Data Pipeline

Sources: the Kaggle Movies Dataset (bulk), the TMDB API (incremental sync), and
a deterministic synthetic generator for offline work. Data is cleaned,
deduplicated and loaded transactionally, then 8 analytical views are built and
refreshed concurrently.

Schema tables, sync mechanics, data-quality rules and the views:
[`docs/data-pipeline.md`](docs/data-pipeline.md).

## 7. AI Analytics

The rule: **the LLM never answers the question -- the database does.** The model
translates English to SQL and summarizes the rows it receives; everything
around it is deterministic (semantic layer, metadata retrieval, strict JSON,
sqlglot guardrails, read-only execution, server-computed confidence).

A real captured request:

> **Question:** Which genres have the highest median ROI?

```sql
SELECT genre, MAX(median_roi) AS median_roi
FROM mv_genre_roi
GROUP BY genre
ORDER BY median_roi DESC
LIMIT 10
```

| genre | median_roi |
|---|---:|
| Drama | 23.061 |
| Horror | 19.000 |
| Crime | 17.550 |
| Action | 16.114 |
| Thriller | 11.807 |

**Confidence: Low** (multiple assumptions were needed) -- with the assumptions
shown to the user, e.g. *"roi" = revenue divided by budget, free or unknown
budgets left out* and *"combined across years so each genre appears once"*.
The summary is written from these rows only: *"Drama shows the strongest
typical return, about 23 times the budget, followed by Horror at roughly
19 times..."*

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
| API response -- uncached | ~1.3 s | FastAPI Cloud; measured on `/api/trends/seasonal` |
| API response -- Redis-cached | ~0.3 s | same endpoint, second request |
| Ask round-trip | ~10 s | includes the LLM call |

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

- **Data:** revenue/budget are sparse and self-reported (~20% of titles report
  revenue); 4.4% of titles have no genre; no franchise/collection data.
- **Analytics:** "genre mix" is share of genre tags, not revenue share; means
  are outlier-driven, so medians are shown alongside them; views are snapshots
  refreshed on a schedule.
- **AI:** requires an external LLM key; the model can still write semantically
  wrong SQL -- the guardrails constrain what it can touch, not what it means.
- **Operations:** the API is public and read-only, with Ask rate-limited per IP.

---

Built with FastAPI · Python 3.12 · PostgreSQL · Redis · React 18 · TypeScript ·
Vite · TanStack Query · Recharts · Groq/OpenAI API · sqlglot · pgvector · Docker
· GitHub Actions · Vercel · FastAPI Cloud · BigQuery (optional).
