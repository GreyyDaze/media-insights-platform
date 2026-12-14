# Analytical SQL Notes

The dashboard is powered by **8 materialized views**. Each one is a standalone
SQL file in [`../sql/mv/`](../sql/mv), registered in
[`../pipeline/insights_etl/analytics/queries.py`](../pipeline/insights_etl/analytics/queries.py),
and served by the API.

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

Measured against the production serving database (Neon, 55,997 titles /
1.8M credits) on PostgreSQL. Build = view creation (`insights_etl mv`);
scan = `EXPLAIN ANALYZE SELECT *` (`insights_etl explain`).

| View | Rows | Build | Scan |
|---|---:|---:|---:|
| `mv_genre_roi` | 722 | 0.99s | 5.5 ms |
| `mv_revenue_growth` | 8,543 | 0.56s | 25.8 ms |
| `mv_top_titles` | 32,622 | 0.71s | 123.7 ms |
| `mv_market_share` | 2,060 | 0.63s | 9.9 ms |
| `mv_franchise_vs_standalone` | 2 | 0.96s | 1.0 ms |
| `mv_seasonal` | 12 | 0.58s | 1.3 ms |
| `mv_director_trajectory` | 60,593 | 2.60s | 191.6 ms |
| `mv_budget_cohorts` | 4 | 0.92s | 1.2 ms |

Every view is served by a sequential scan. Six answer in ~1-10 ms; the two
largest (top titles, director trajectory) take ~125-190 ms, still interactive.
The monthly workflow refreshes them with `REFRESH MATERIALIZED VIEW
CONCURRENTLY` so the dashboard stays readable during a refresh; the unique
indexes on every view are what make that possible.

## Sample results

Median ROI by genre, 2024 (`mv_genre_roi`) - the median resists blockbuster
outliers:

| genre | title_count | median_roi | roi_rank |
|---|---:|---:|---:|
| Family | 26 | 3.575 | 1 |
| Mystery | 13 | 2.160 | 2 |
| Music | 10 | 1.931 | 3 |

Budget cohorts (`mv_budget_cohorts`) - higher budget bands do **not** buy
higher return. The mean is outlier-driven, so both figures are shown:

| quartile | titles | budget band | avg_roi | median_roi |
|---|---:|---|---:|---:|
| 1 (smallest) | 2,835 | 1k–2.8M | 37.249 | 2.834 |
| 2 | 2,835 | 2.8M–10M | 4.280 | 1.590 |
| 3 | 2,834 | 10M–28M | 2.912 | 1.453 |
| 4 (biggest) | 2,834 | 28M–659M | 2.622 | 2.015 |

Studio-size segments (`mv_franchise_vs_standalone`) - this compares titles from
companies with 3+ titles against smaller companies; it is **not** a franchise
analysis (no collection data exists):

| segment | titles | avg_roi | median_roi |
|---|---:|---:|---:|
| multi_title_studio | 30,161 | 7.949 | 2.000 |
| small_studio | 13,736 | 7.608 | 1.210 |

## Query runner

`query_view()` is the safe access path used by the API and tests. It binds all
filter values as parameters and restricts identifiers to a per-view whitelist,
so it cannot be used for SQL injection:

```python
from insights_etl.analytics import query_view

query_view(engine, "mv_top_titles", filters={"genre": "Comedy"}, limit=20)
query_view(engine, "mv_budget_cohorts", filters={"budget_quartile": [1, 4]})
```
