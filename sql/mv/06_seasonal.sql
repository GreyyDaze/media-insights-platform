-- mv_seasonal  |  endpoint: /api/trends/seasonal
-- Technique: date extraction (EXTRACT month) + conditional aggregation with
-- both COUNT(*) FILTER (WHERE ...) and CASE inside AVG.

DROP MATERIALIZED VIEW IF EXISTS mv_seasonal CASCADE;

CREATE MATERIALIZED VIEW mv_seasonal AS
SELECT
    extract(month FROM release_date)::int                     AS month,
    count(*)                                                  AS releases,
    sum(revenue)                                              AS total_revenue,
    round(avg(NULLIF(revenue, 0))::numeric, 0)                AS avg_revenue,
    count(*) FILTER (WHERE revenue > 0)                       AS titles_with_revenue,
    -- Budgets below $1,000 are data-entry noise (revenue / 1 dollar) that
    -- would otherwise dominate the monthly average ROI.
    round(avg(CASE WHEN budget >= 1000 AND revenue > 0
                   THEN revenue::numeric / budget END), 3)    AS avg_roi
FROM titles
WHERE release_date IS NOT NULL
GROUP BY extract(month FROM release_date);

CREATE UNIQUE INDEX IF NOT EXISTS ux_mv_seasonal ON mv_seasonal (month);
