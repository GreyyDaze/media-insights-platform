# Data Model

Source of truth for the pipeline is [../pipeline/insights_etl/schemas.py](../pipeline/insights_etl/schemas.py).

## Lineage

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
(JSON-encoded `genres` / `cast` / `crew` columns) regardless of whether they
came from Kaggle, a local CSV, the TMDB API sync, or the synthetic generator.

**Provenance.** Production data is [The Movies Dataset](https://www.kaggle.com/datasets/rounakbanik/the-movies-dataset)
(rounakbanik) for the bulk seed, then `python -m insights_etl sync` for monthly
incremental updates from the TMDB API. The synthetic generator is only a
fallback so the repo runs offline. `budget` / `revenue` of `0` from TMDB means
*unknown* and is stored as `NULL`.

## Tables

Column order and dtypes below are enforced by `enforce_contract()` before load.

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
| `rating` | NUMERIC(3,1) / FLOAT64 | 0–10 (TMDB vote average) |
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

### `ratings_daily` (time series)
| column | type | notes |
|---|---|---|
| `title_id` | BIGINT / INT64 | FK → `titles`, ON DELETE CASCADE |
| `rating_date` | DATE / DATE | |
| `avg_rating` | NUMERIC(4,2) / FLOAT64 | |
| `vote_count` | INTEGER / INT64 | |
| | | PK (`title_id`, `rating_date`) |

> `ratings_daily` comes from the raw user-ratings file (`ratings.csv`,
> `userId,movieId,rating,timestamp`), which the extractor aggregates to a daily
> per-title average with a streaming group-by that keeps memory bounded. The
> synthetic generator emits it directly for offline runs; a static CSV with no
> `ratings.csv` leaves it empty.

### `sync_state` (ingestion bookkeeping)
| column | type | notes |
|---|---|---|
| `key` | TEXT | PK, e.g. `tmdb.sync.cursor` |
| `value` | TEXT | last successful sync date (ISO) |
| `updated_at` | TIMESTAMPTZ | last write time |

Not part of the analytics contract — it only records how far the incremental
sync has advanced, shared by local runs and the scheduled CI job.

## Convenience view

`v_titles` joins genres back onto titles as an array, matching the PRD's
`titles.genre[]` access pattern:

```sql
SELECT title_id, title, release_year, genres FROM v_titles LIMIT 3;
```

## Referential integrity

Foreign keys are enforced in PostgreSQL and the transform filters credits and
ratings to known title ids, so the loaded data has **zero orphans**. Verified
after a load:

```sql
SELECT count(*) FROM credits c
LEFT JOIN titles t ON t.title_id = c.title_id
WHERE t.title_id IS NULL;   -- 0
```

## Observed row counts

From a full pipeline run using the synthetic generator at default settings
(`SYNTHETIC_TITLES=20000`):

| table | rows (synthetic) | rows (The Movies Dataset, approx.) |
|---|---|---|
| `titles` | 20,000 | ~45,000 |
| `genres` | 19 | 19 |
| `title_genres` | 40,101 | ~90,000 |
| `credits` | 290,185 | ~1,000,000 |
| `ratings_daily` | 30,000 | ~25,000,000 |

The real dataset totals roughly **26M rows**, dominated by the aggregated
`ratings_daily` rollup of the 26M raw user ratings. Exact counts depend on the
dataset snapshot; verify after a load with `SELECT count(*) FROM <table>`.

The 8 analytical queries in Phase 2 are written to run against either store.
