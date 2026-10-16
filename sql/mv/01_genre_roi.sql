-- mv_genre_roi  |  endpoint: /api/trends/genre-roi
-- Technique: ordered-set aggregate (percentile_cont / median) + CTE + window RANK.
-- Median ROI (revenue / budget) per genre per release year, ranked within year.
-- Only titles with a known budget and revenue are eligible (0 means "unknown").

DROP MATERIALIZED VIEW IF EXISTS mv_genre_roi CASCADE;

CREATE MATERIALIZED VIEW mv_genre_roi AS
WITH title_roi AS (
    SELECT
        t.release_year                        AS release_year,
        g.name                                AS genre,
        t.revenue::numeric / NULLIF(t.budget, 0) AS roi
    FROM titles t
    JOIN title_genres tg ON tg.title_id = t.title_id
    JOIN genres g        ON g.genre_id = tg.genre_id
    WHERE t.budget > 0
      AND t.revenue > 0
      AND t.release_year IS NOT NULL
),
per_genre_year AS (
    SELECT
        genre,
        release_year,
        count(*)                                                  AS title_count,
        (percentile_cont(0.5) WITHIN GROUP (ORDER BY roi))::numeric AS median_roi,
        avg(roi)::numeric                                         AS mean_roi
    FROM title_roi
    GROUP BY genre, release_year
    HAVING count(*) >= 5
)
SELECT
    genre,
    release_year,
    title_count,
    round(median_roi, 3) AS median_roi,
    round(mean_roi, 3)   AS mean_roi,
    rank() OVER (PARTITION BY release_year ORDER BY median_roi DESC) AS roi_rank
FROM per_genre_year;

CREATE UNIQUE INDEX IF NOT EXISTS ux_mv_genre_roi ON mv_genre_roi (genre, release_year);
