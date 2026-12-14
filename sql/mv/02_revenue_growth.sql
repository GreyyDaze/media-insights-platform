-- mv_revenue_growth  |  endpoint: /api/trends/revenue-growth
-- Technique: LAG() window function + named WINDOW clause for month-over-month growth.
-- Monthly revenue per genre with the previous month and the % change.
-- Growth is only reported when the previous row is the calendar-adjacent month:
-- with sparse release months, LAG would otherwise compare 1916-12 to 1924-03
-- and label an eight-year gap "month over month".

DROP MATERIALIZED VIEW IF EXISTS mv_revenue_growth CASCADE;

CREATE MATERIALIZED VIEW mv_revenue_growth AS
WITH monthly AS (
    SELECT
        g.name                                          AS genre,
        date_trunc('month', t.release_date)::date       AS month,
        sum(t.revenue)                                  AS revenue
    FROM titles t
    JOIN title_genres tg ON tg.title_id = t.title_id
    JOIN genres g        ON g.genre_id = tg.genre_id
    WHERE t.revenue > 0
      AND t.release_date IS NOT NULL
    GROUP BY g.name, date_trunc('month', t.release_date)
)
SELECT
    genre,
    month,
    revenue,
    lag(revenue) OVER w AS prev_revenue,
    CASE
        WHEN lag(month) OVER w = (month - interval '1 month')::date
        THEN round(
            (revenue - lag(revenue) OVER w) / NULLIF(lag(revenue) OVER w, 0) * 100,
            2
        )
    END AS mom_growth_pct
FROM monthly
WINDOW w AS (PARTITION BY genre ORDER BY month);

CREATE UNIQUE INDEX IF NOT EXISTS ux_mv_revenue_growth ON mv_revenue_growth (genre, month);
