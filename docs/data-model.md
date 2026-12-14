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
incremental updates from the TMDB API. The synthetic generator is for offline
dev/demo only and must be requested explicitly (`--source synthetic`); `auto`
never falls back to it. `budget` / `revenue` of `0` from TMDB means *unknown*
and is stored as `NULL` (the Kaggle bulk seed keeps its literal zeros, which the
analytics filter out with `> 0`).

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

Point-in-time snapshots -- re-check after a load with `SELECT count(*)`.

| table | serving DB (snapshot) | synthetic (default settings, 20k titles) |
|---|---:|---:|
| `titles` | 55,997 | 20,000 |
| `genres` | 20 | 19 |
| `title_genres` | 115,683 | 40,101 |
| `credits` | 1,836,414 | 290,185 |
| `ratings_daily` | (BigQuery only) | 30,000 |

`ratings_daily` is full-grain history and lives in BigQuery, not the serving
layer. The raw user-ratings file is ~26M rows before aggregation.

The 8 analytical materialized views in [`../sql/mv/`](../sql/mv) run against
either store.
