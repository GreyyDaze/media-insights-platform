# Data Pipeline

Data sources, ETL, incremental synchronization, transformations, data quality and
the analytical materialized views.

## Data sources

| Source | Used for | Notes |
|---|---|---|
| [The Movies Dataset](https://www.kaggle.com/datasets/rounakbanik/the-movies-dataset) (Kaggle) | Bulk seed | movies metadata, credits, user ratings |
| TMDB API | Incremental refresh | titles changed since the stored cursor |
| Synthetic generator | Offline dev/demo | deterministic; must be requested explicitly (`--source synthetic`) |
| BigQuery | Warehouse | optional full-grain store |

`ETL_SOURCE=auto` picks local CSVs if present, else Kaggle if credentials are
set, otherwise it **raises** -- it never silently falls back to synthetic data.
`budget` / `revenue` of `0` from TMDB means *unknown* and is stored as `NULL`;
the Kaggle seed keeps literal zeros, which the analytics filter out with `> 0`.

## Flow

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

## Normalized tables

Column order and dtypes are enforced by `enforce_contract()` before load
(source of truth: `pipeline/insights_etl/schemas.py`).

### `titles`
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

### `genres`
| column | type | notes |
|---|---|---|
| `genre_id` | INTEGER / INT64 | PK (TMDB genre id) |
| `name` | TEXT / STRING | e.g. `Action` |

### `title_genres` (junction)
| column | type | notes |
|---|---|---|
| `title_id` | BIGINT / INT64 | FK → `titles`, ON DELETE CASCADE |
| `genre_id` | INTEGER / INT64 | FK → `genres` |
| | | PK (`title_id`, `genre_id`) |

### `credits`
| column | type | notes |
|---|---|---|
| `credit_id` | BIGINT / INT64 | PK, surrogate (generated) |
| `title_id` | BIGINT / INT64 | FK → `titles`, ON DELETE CASCADE |
| `person_name` | TEXT / STRING | |
| `role` | TEXT / STRING | cast: character; crew: job |
| `department` | TEXT / STRING | `Acting`, `Directing`, `Writing`, … |

### `ratings_daily` (BigQuery only)
| column | type | notes |
|---|---|---|
| `title_id` | BIGINT / INT64 | FK → `titles` |
| `rating_date` | DATE | |
| `avg_rating` | NUMERIC(4,2) / FLOAT64 | |
| `vote_count` | INTEGER / INT64 | |
| | | PK (`title_id`, `rating_date`) |

Derived from the raw user-ratings file (`userId,movieId,rating,timestamp`) with
a streaming group-by that keeps memory bounded (weighted averages via
sum/count, never averaging averages).

### `sync_state` (ingestion bookkeeping)
| column | type | notes |
|---|---|---|
| `key` | TEXT | PK, e.g. `tmdb.sync.cursor` |
| `value` | TEXT | last successful sync date (ISO) |
| `updated_at` | TIMESTAMPTZ | last write time |

## Transform & data quality

- Defensive JSON parsing (strict JSON **and** single-quoted Python literals from
  Kaggle exports); malformed rows are counted, not fatal.
- Titles deduplicated by id (last wins); ids that fail to parse are dropped and
  counted.
- Referential integrity enforced before load: credits and ratings are filtered
  to title ids that actually exist, so loaders can enable foreign keys.
- A quality report records dropped ids, deduped titles, bad JSON, and final
  table counts.

## Load

- **Postgres (serving):** `COPY` into truncated tables inside **one
  transaction** (idempotent, atomic for readers).
- **Incremental upsert:** dimensions merged with `ON CONFLICT`; fact tables
  deleted and re-inserted per affected title; also one transaction.
- **BigQuery (warehouse, optional):** raw source files plus clean dimensions.

## Incremental sync

`python -m insights_etl sync` asks TMDB for titles changed since the cursor in
`sync_state`, normalizes them, and upserts only those titles (with a
continuing `credit_id` so new credit rows never collide). Re-running the same
day is idempotent. The monthly GitHub workflow runs sync, then refreshes views
concurrently.

## Analytical materialized views

Built from `sql/mv/`, registered in
`pipeline/insights_etl/analytics/queries.py`:

| # | View | Endpoint | Technique |
|---|---|---|---|
| 1 | `mv_genre_roi` | `/api/trends/genre-roi` | CTE + `percentile_cont` (median) + `RANK()` |
| 2 | `mv_revenue_growth` | `/api/trends/revenue-growth` | `LAG()` + named `WINDOW` clause |
| 3 | `mv_top_titles` | `/api/top-items/titles` | Bayesian weighted rating + CTE + `HAVING` + `ROW_NUMBER`/`RANK` |
| 4 | `mv_market_share` | `/api/trends/market-share` | `SUM() OVER (PARTITION BY year)` |
| 5 | `mv_studio_segments` | `/api/overview/studio-segments` | CTE + self-join + conditional aggregation |
| 6 | `mv_seasonal` | `/api/trends/seasonal` | date `extract` + `FILTER`/`CASE` aggregation |
| 7 | `mv_director_trajectory` | `/api/drill-down/director` | `ROW_NUMBER()` + running window average |
| 8 | `mv_budget_cohorts` | `/api/overview/budget-cohorts` | `NTILE(4)` + grouped aggregation |

Together they cover window functions, CTEs, ordered-set aggregates,
partitioned aggregates, conditional aggregation, self-joins, date functions,
`HAVING`, and `NTILE`. Every view has a unique index so it can be refreshed
`CONCURRENTLY` without blocking readers.

## Running it

```bash
make db-up                 # Postgres + Redis (Docker)
make load-data-synthetic   # offline data + views
make mv                    # (re)build materialized views
make refresh               # refresh in place
make sync                  # TMDB incremental sync (needs TMDB_API_KEY)
```
