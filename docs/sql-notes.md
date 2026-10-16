# Analytical SQL Notes

The dashboard is powered by **8 materialized views**. Each one is a standalone
SQL file in [`../sql/mv/`](../sql/mv), registered in
[`../pipeline/insights_etl/analytics/queries.py`](../pipeline/insights_etl/analytics/queries.py),
and exposed by the API layer in a later phase.

Why materialized views: the dashboard needs interactive response times over
aggregations that are expensive to compute on demand. We compute them once at
load time and serve cached rows. Refreshing is a single `REFRESH MATERIALIZED
VIEW` per view (`make refresh`, or `--concurrently` to avoid blocking readers).

Build/refresh them with:

```bash
python -m insights_etl mv          # build (drop + create)
python -m insights_etl refresh     # refresh in place
python -m insights_etl explain     # EXPLAIN ANALYZE each view
```

## The eight queries

| # | View | Endpoint | SQL technique | Source |
|---|---|---|---|---|
| 1 | `mv_genre_roi` | `/api/trends/genre-roi` | CTE + `percentile_cont` (median) + `RANK()` | [01](../sql/mv/01_genre_roi.sql) |
| 2 | `mv_revenue_growth` | `/api/trends/revenue-growth` | `LAG()` + named `WINDOW` clause | [02](../sql/mv/02_revenue_growth.sql) |
| 3 | `mv_top_titles` | `/api/top-items/titles` | CTE + `HAVING` + `ROW_NUMBER`/`RANK` | [03](../sql/mv/03_top_titles.sql) |
| 4 | `mv_market_share` | `/api/trends/market-share` | `SUM() OVER (PARTITION BY year)` | [04](../sql/mv/04_market_share.sql) |
| 5 | `mv_franchise_vs_standalone` | `/api/overview/franchise-vs-standalone` | CTE + self-join + conditional aggregation | [05](../sql/mv/05_franchise_vs_standalone.sql) |
| 6 | `mv_seasonal` | `/api/trends/seasonal` | date `extract` + `FILTER`/`CASE` aggregation | [06](../sql/mv/06_seasonal.sql) |
| 7 | `mv_director_trajectory` | `/api/drill-down/director` | `ROW_NUMBER()` + running window average | [07](../sql/mv/07_director_trajectory.sql) |
| 8 | `mv_budget_cohorts` | `/api/overview/budget-cohorts` | `NTILE(4)` + grouped aggregation | [08](../sql/mv/08_budget_cohorts.sql) |

Together these cover: window functions (`LAG`, `RANK`, `ROW_NUMBER`, running
`AVG`), CTEs, ordered-set aggregates (median), partitioned window aggregates,
conditional aggregation (`FILTER`, `CASE`), self-joins, date functions,
`HAVING`, and `NTILE` cohorting.

## Observed build + scan costs

Measured locally against the synthetic dataset (20,000 titles / 290k credits)
on PostgreSQL 16. Build = view creation; scan = `EXPLAIN ANALYZE SELECT *`.

| View | Rows | Build | Scan |
|---|---:|---:|---:|
| `mv_genre_roi` | 1,444 | 0.18s | 0.29 ms |
| `mv_revenue_growth` | 14,432 | 0.09s | 2.90 ms |
| `mv_top_titles` | 1,000 | 0.21s | 0.22 ms |
| `mv_market_share` | 1,444 | 0.05s | 0.29 ms |
| `mv_franchise_vs_standalone` | 2 | 0.03s | 0.015 ms |
| `mv_seasonal` | 12 | 0.02s | 0.014 ms |
| `mv_director_trajectory` | 20,000 | 0.10s | 3.53 ms |
| `mv_budget_cohorts` | 4 | 0.02s | 0.014 ms |

Every view is served by a sequential scan in well under a few milliseconds —
fast enough for the interactive dashboard without further tuning. At a larger
scale the natural next step is to index each view's filter columns (the unique
indexes already exist for refreshes) and switch the hot ones to
`REFRESH ... CONCURRENTLY`.

## Sample results

Median ROI by genre, 2024 (`mv_genre_roi`):

| genre | title_count | median_roi | roi_rank |
|---|---:|---:|---:|
| Comedy | 26 | 1.712 | 1 |
| Documentary | 19 | 1.503 | 2 |
| Family | 26 | 1.351 | 3 |

Budget cohorts (`mv_budget_cohorts`) — higher budget bands do **not** buy
higher ROI here, which is exactly the kind of finding the dashboard surfaces:

| quartile | titles | budget band | avg_roi |
|---|---:|---|---:|
| 1 | 4,263 | 9k–2.9M | 1.556 |
| 4 | 4,262 | 34M–18.6B | 1.524 |

Franchise vs standalone (`mv_franchise_vs_standalone`): multi-title companies
(franchises) reach slightly higher average ROI (1.552) than standalone
companies (1.528) on comparable average ratings.

## Query runner

`query_view()` is the safe access path used by the API and tests. It binds all
filter values as parameters and restricts identifiers to a per-view whitelist,
so it cannot be used for SQL injection:

```python
from insights_etl.analytics import query_view

query_view(engine, "mv_top_titles", filters={"genre": "Comedy"}, limit=20)
query_view(engine, "mv_budget_cohorts", filters={"budget_quartile": [1, 4]})
```
