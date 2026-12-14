-- mv_budget_cohorts  |  endpoint: /api/overview/budget-cohorts
-- Technique: NTILE(4) to split titles into budget quartiles, then grouped
-- efficiency metrics per cohort (budget band -> rating / revenue / ROI).

DROP MATERIALIZED VIEW IF EXISTS mv_budget_cohorts CASCADE;

CREATE MATERIALIZED VIEW mv_budget_cohorts AS
WITH banded AS (
    SELECT
        title_id,
        budget,
        revenue,
        rating,
        ntile(4) OVER (ORDER BY budget) AS budget_quartile
    FROM titles
    -- Budgets below $1,000 are data-entry noise (revenue / 1 dollar) that
    -- would otherwise dominate the cohort's average ROI.
    WHERE budget >= 1000
)
SELECT
    budget_quartile,
    count(*)                                          AS titles,
    min(budget)                                       AS min_budget,
    max(budget)                                       AS max_budget,
    round(avg(rating)::numeric, 3)                    AS avg_rating,
    sum(revenue)                                      AS total_revenue,
    round(avg(CASE WHEN revenue > 0
                   THEN revenue::numeric / budget END), 3) AS avg_roi,
    -- Median: the mean is dominated by a few micro-budget hits (37x vs ~2x).
    round((percentile_cont(0.5) WITHIN GROUP (
        ORDER BY CASE WHEN revenue > 0 THEN revenue::numeric / budget END))::numeric, 3)
        AS median_roi
FROM banded
GROUP BY budget_quartile;

CREATE UNIQUE INDEX IF NOT EXISTS ux_mv_budget_cohorts
    ON mv_budget_cohorts (budget_quartile);
