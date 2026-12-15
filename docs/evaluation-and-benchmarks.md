# Evaluation and Benchmarks

Data correctness checks, analytical validation, test results, query performance
and how all of it is reproduced.

## Test results

| Suite | Command | Result |
|---|---|---|
| Backend unit tests | `make test` | **122 passed**, 33 skipped (integration tests need `IT_DATABASE_URL`) |
| Backend integration (real Postgres) | `IT_DATABASE_URL=… pytest` | **33 passed** |
| Frontend tests (Vitest) | `make frontend-test` | **64 passed** across 15 files |
| Lint | `make lint` / `npm run lint` | clean |
| Type check | `npm run typecheck` | clean |
| Production build | `npm run build` | clean |

Guardrail coverage is deliberately adversarial: 25+ parametrized cases cover
multi-statement injection, unknown tables/columns, depth caps, LIMIT injection,
table-valued functions (`pg_read_file`, `generate_series`), disallowed scalar
functions (`pg_sleep`) and `LIMIT ALL`, and the pipeline tests assert that
nothing executes when a query is rejected.

## Data correctness validation

Run against the serving database (55,997 titles, 1.8M credits):

| Check | Result |
|---|---|
| Orphan rows (`title_genres→titles`, `title_genres→genres`, `credits→titles`) | 0 |
| Ratings outside 0-10 | 0 |
| Negative budget / revenue / votes | 0 |
| `release_year` vs `release_date` mismatches | 0 |
| Future release years | 0 |
| Market-share rows per year sum to 100 (genre-tag shares) | yes (e.g. 2025: 100.02) |
| `mv_genre_roi` median vs independent `percentile_cont` recompute | exact match |
| `mv_seasonal` counts/ROI vs base-table recompute | exact match |
| `mv_top_titles` per-genre ranks contiguous (no truncation) | yes |
| `mv_director_trajectory` duplicate (director, film) pairs | none |

Known data characteristics (not bugs): 2,446 titles (4.4%) have no genre tag;
86 have no release year; only 11,169 of 55,997 titles report revenue.

## Query performance

Measured against the production serving database (Neon) with
`python -m insights_etl explain` (PostgreSQL sequential scans).

| View | Rows | Build | Scan |
|---|---:|---:|---:|
| `mv_genre_roi` | 722 | 0.99s | 5.5 ms |
| `mv_revenue_growth` | 8,543 | 0.56s | 25.8 ms |
| `mv_top_titles` | 32,622 | 0.71s | 123.7 ms |
| `mv_market_share` | 2,060 | 0.63s | 9.9 ms |
| `mv_studio_segments` | 2 | 0.96s | 1.0 ms |
| `mv_seasonal` | 12 | 0.58s | 1.3 ms |
| `mv_director_trajectory` | 60,593 | 2.60s | 191.6 ms |
| `mv_budget_cohorts` | 4 | 0.92s | 1.2 ms |

API latency: 1.34 s uncached and 0.30 s cached (see the measurement table
below). All views are refreshed with `REFRESH MATERIALIZED VIEW CONCURRENTLY`
in the monthly workflow, so refreshes do not block readers.

## Measurement details (reproducibility)

Every performance number is a **single observation**, not a statistically
repeated benchmark. What was actually run:

| Number | Requests | Repeated? | Warm/cold | Conditions |
|---|---|---|---|---|
| DB execution time, 1-192 ms per view | 1 `EXPLAIN ANALYZE SELECT *` per view | no | warm (views pre-built) | Production database, Neon, PostgreSQL; total execution time of each view's SQL |
| API uncached, 1.34 s | 1 | no | first request after a deploy -- may include a cold start | `GET /api/trends/seasonal`, no query parameters |
| API cached, 0.30 s | 2 | yes (0.302 s, 0.299 s) | warm | identical URL and parameters as the uncached request |
| Ask round-trip, 10.3 s first / 2.2 s warm | 3 | no | first = cold, next two warm | Groq via the OpenAI-compatible API, model `openai/gpt-oss-120b` |

Caveats:
- Requests went over the public internet from a laptop to FastAPI Cloud, one
  at a time (no concurrency, no load testing).
- Single measurements show the order of magnitude and the cache effect; they
  do not establish p95/p99 latency.
- Uncached and cached requests used exactly the same endpoint and parameters,
  so the difference is attributable to the Redis cache.

## Benchmark methodology

- **Tests:** `pytest` (unit) plus the same suite with `IT_DATABASE_URL` set to a
  local `postgres:16` (integration); Vitest for the dashboard.
- **Scan costs:** `EXPLAIN ANALYZE SELECT *` per view via
  `python -m insights_etl explain`; build times from `python -m insights_etl mv`.
- **Data checks:** direct SQL against the serving database (counts, orphan
  joins, domain checks), with every aggregate recomputed independently from the
  base tables before trusting a view.
- All numbers are snapshots -- re-run the commands above after a load.

## Sample results

Median ROI by genre, 2024 (`mv_genre_roi`) -- the median resists blockbuster
outliers:

| genre | title_count | median_roi | roi_rank |
|---|---:|---:|---:|
| Family | 26 | 3.575 | 1 |
| Mystery | 13 | 2.160 | 2 |
| Music | 10 | 1.931 | 3 |

Budget cohorts (`mv_budget_cohorts`) -- the mean is outlier-driven, so both are
shown:

| quartile | titles | budget band | avg_roi | median_roi |
|---|---:|---|---:|---:|
| 1 (smallest) | 2,835 | 1k-2.8M | 37.249 | 2.834 |
| 2 | 2,835 | 2.8M-10M | 4.280 | 1.590 |
| 3 | 2,834 | 10M-28M | 2.912 | 1.453 |
| 4 (biggest) | 2,834 | 28M-659M | 2.622 | 2.015 |

## Query runner

`query_view()` is the safe access path used by the API and tests: it binds all
filter values as parameters and restricts identifiers to a per-view whitelist,
so it cannot be used for SQL injection.

```python
from insights_etl.analytics import query_view

query_view(engine, "mv_top_titles", filters={"genre": "Comedy"}, limit=20)
query_view(engine, "mv_budget_cohorts", filters={"budget_quartile": [1, 4]})
```
