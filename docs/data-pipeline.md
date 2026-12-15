# Data Pipeline

> **In one paragraph.** Public movie data is pulled from Kaggle (bulk) and the
> TMDB API (updates), cleaned into a small normalized schema, loaded into
> PostgreSQL in one transaction, and precomputed into 8 analytical views that
> the dashboard reads. This document covers where the data comes from, how it is
> cleaned, and what the views mean. Column-level schemas are in the technical
> reference at the end.

## What this means for a reader

- **Where the numbers come from:** public TMDB catalogue data, not proprietary
  studio figures.
- **Why ROI is a subset:** budget and revenue are self-reported and often
  missing (only ~20% of titles report revenue). ROI is computed only from
  titles that report both -- treat it as *"return among titles with known
  figures"*, not a market-wide return.
- **How fresh it is:** views are snapshots, refreshed when the pipeline runs
  (scheduled monthly sync), not in real time.

## Data sources

| Source | Used for | Notes |
|---|---|---|
| [The Movies Dataset](https://www.kaggle.com/datasets/rounakbanik/the-movies-dataset) (Kaggle) | Bulk seed | movies metadata, credits, user ratings |
| TMDB API | Incremental refresh | titles changed since the stored cursor |
| Synthetic generator | Offline dev/demo | deterministic; must be requested explicitly (`--source synthetic`) |
| BigQuery | Warehouse | optional full-grain store |

`ETL_SOURCE=auto` picks local CSVs if present, else Kaggle if credentials are
set, otherwise it **raises** -- it never silently falls back to synthetic data.
`budget`/`revenue` of `0` from TMDB means *unknown* and is stored as `NULL`; the
Kaggle seed keeps literal zeros, which the analytics filter out with `> 0`.

## How data moves

```
raw source                          normalized warehouse
-----------                         --------------------
movies CSV  ─┐
credits CSV ─┼─► extract ─► transform ─┬─► genres
ratings CSV ─┘   (CSV / Kaggle /       ├─► titles
                  TMDB API /           ├─► title_genres
                  synthetic)           ├─► credits
                                       └─► ratings_daily
```

The transform layer is format-agnostic: it consumes TMDB-style raw frames
(JSON-encoded `genres` / `cast` / `crew` columns) regardless of origin.

## Cleaning and quality checks

- Defensive JSON parsing (strict JSON **and** single-quoted Python literals
  from Kaggle exports); malformed rows are counted, not fatal.
- Titles deduplicated by id; unparseable ids dropped and counted.
- Referential integrity enforced before load: credits and ratings are filtered
  to title ids that exist, so foreign keys can be enforced.
- A quality report records dropped ids, deduped titles, bad JSON and final
  counts.

Verified on the serving database: 0 orphan rows, 0 out-of-range ratings, 0
negative budget/revenue/votes, 0 release-year/date mismatches.

## Loading

- **Postgres (serving):** `COPY` into truncated tables inside **one
  transaction** -- idempotent and atomic for readers.
- **Incremental upsert:** dimensions merged with `ON CONFLICT`; fact rows
  deleted and re-inserted per affected title; also one transaction.
- **BigQuery (optional):** raw source files plus clean dimensions.

## Keeping data fresh

`python -m insights_etl sync` asks TMDB for titles changed since the cursor in
`sync_state`, normalizes them and upserts only those titles (new credit ids
continue after the current maximum). Re-running is idempotent. The monthly
workflow runs the sync, loads the warehouse and refreshes the views
concurrently so the dashboard stays readable.

## The analytical views

Each view answers one product question. They are built from `sql/mv/` and
registered in `pipeline/insights_etl/analytics/queries.py`.

| # | View | Endpoint | Answers |
|---|---|---|---|
| 1 | `mv_genre_roi` | `/api/trends/genre-roi` | What is the median return per genre and year? |
| 2 | `mv_revenue_growth` | `/api/trends/revenue-growth` | How does monthly revenue change per genre? |
| 3 | `mv_top_titles` | `/api/top-items/titles` | Which titles are credible, per genre and overall? |
| 4 | `mv_market_share` | `/api/trends/market-share` | How is the year's genre mix composed? |
| 5 | `mv_studio_segments` | `/api/overview/studio-segments` | Do multi-title studios perform differently? |
| 6 | `mv_seasonal` | `/api/trends/seasonal` | Which release months return the most? |
| 7 | `mv_director_trajectory` | `/api/drill-down/director` | How did a director's ratings evolve? |
| 8 | `mv_budget_cohorts` | `/api/overview/budget-cohorts` | Does a bigger budget buy a better return? |

They cover window functions, CTEs, ordered-set aggregates, conditional
aggregation, self-joins, `HAVING` and `NTILE`. Every view has a unique index so
it can be refreshed `CONCURRENTLY`.

## Running it

```bash
make db-up                 # Postgres + Redis (Docker)
make load-data-synthetic   # offline data + views
make mv                    # (re)build materialized views
make refresh                # refresh in place
make sync                  # TMDB incremental sync (needs TMDB_API_KEY)
```

---

## Technical reference

### Table schemas

Column order and dtypes are enforced by `enforce_contract()` before load
(source of truth: `pipeline/insights_etl/schemas.py`).

**`titles`**

| column | type (Postgres / BigQuery) | notes |
|---|---|---|
| `title_id` | BIGINT / INT64 | PK, source movie id |
| `title` | TEXT / STRING | falls back to `original_title` |
| `type` | TEXT / STRING | `movie` (default) / `tv` |
| `release_date` | DATE / DATE | null when unparseable |
| `release_year` | SMALLINT / INT64 | derived from `release_date` |
| `budget` | BIGINT / INT64 | 0 treated as "unknown" by analytics |
| `revenue` | BIGINT / INT64 | 0 treated as "unknown" by analytics |
| `rating` | NUMERIC(3,1) / FLOAT64 | 0-10 (TMDB vote average) |
| `vote_count` | BIGINT / INT64 | |
| `runtime` | SMALLINT / INT64 | minutes |
| `language` | TEXT / STRING | ISO code |
| `production_company` | TEXT / STRING | first production company |

**`genres`**: `genre_id` (INTEGER, PK, TMDB id), `name` (TEXT).

**`title_genres`** (junction): `title_id` (FK → `titles`, ON DELETE CASCADE),
`genre_id` (FK → `genres`), PK (`title_id`, `genre_id`).

**`credits`**: `credit_id` (BIGINT PK, surrogate), `title_id` (FK → `titles`,
ON DELETE CASCADE), `person_name`, `role` (cast character / crew job),
`department` (`Acting`, `Directing`, `Writing`, …).

**`ratings_daily`** (BigQuery only): `title_id` (FK), `rating_date` (DATE),
`avg_rating` (NUMERIC(4,2)), `vote_count` (INTEGER), PK (`title_id`,
`rating_date`).

**`sync_state`**: `key` (TEXT PK), `value` (TEXT), `updated_at` (TIMESTAMPTZ).

### Observed row counts

Point-in-time snapshots -- re-check after a load with `SELECT count(*)`.

| table | serving DB (snapshot) | synthetic (defaults, 20k titles) |
|---|---:|---:|
| `titles` | 55,997 | 20,000 |
| `genres` | 20 | 19 |
| `title_genres` | 115,683 | 40,101 |
| `credits` | 1,836,414 | 290,185 |
| `ratings_daily` | (BigQuery only) | 30,000 |
