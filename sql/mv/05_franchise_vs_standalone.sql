-- mv_franchise_vs_standalone  |  endpoint: /api/overview/franchise-vs-standalone
-- Technique: CTE + self-join (titles joined to a company-level aggregate derived
-- from titles) + conditional label + grouped comparison.
-- NOTE ON NAMING: this does not identify real franchises (no collection data).
-- It segments titles by the size of their production company: a studio with
-- >= 3 titles in the catalogue vs a smaller one. Segments are named for what
-- they measure so the label cannot be read as "franchise".

DROP MATERIALIZED VIEW IF EXISTS mv_franchise_vs_standalone CASCADE;

CREATE MATERIALIZED VIEW mv_franchise_vs_standalone AS
WITH company_stats AS (
    SELECT
        production_company AS company,
        count(*)           AS title_count
    FROM titles
    WHERE production_company IS NOT NULL
    GROUP BY production_company
),
segmented AS (
    SELECT
        t.title_id,
        t.rating,
        t.budget,
        t.revenue,
        CASE
            WHEN cs.title_count >= 3 THEN 'multi_title_studio'
            ELSE 'small_studio'
        END AS segment
    FROM titles t
    JOIN company_stats cs ON cs.company = t.production_company
    WHERE t.production_company IS NOT NULL
)
SELECT
    segment,
    count(*)                                          AS titles,
    round(avg(rating)::numeric, 3)                    AS avg_rating,
    sum(revenue)                                      AS total_revenue,
    round(avg(NULLIF(revenue, 0))::numeric, 0)        AS avg_revenue,
    -- Budgets below $1,000 are data-entry noise (revenue / 1 dollar) that
    -- would otherwise dominate the segment average ROI.
    round(avg(CASE WHEN budget >= 1000 AND revenue > 0
                   THEN revenue::numeric / budget END), 3) AS avg_roi,
    round((percentile_cont(0.5) WITHIN GROUP (
        ORDER BY CASE WHEN budget >= 1000 AND revenue > 0
                      THEN revenue::numeric / budget END))::numeric, 3) AS median_roi
FROM segmented
GROUP BY segment;

CREATE UNIQUE INDEX IF NOT EXISTS ux_mv_franchise_standalone
    ON mv_franchise_vs_standalone (segment);
