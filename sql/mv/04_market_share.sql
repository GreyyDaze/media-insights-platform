-- mv_market_share  |  endpoint: /api/trends/market-share
-- Technique: window aggregate SUM() OVER (PARTITION BY year) to compute each
-- genre's share of releases within a year, without a self-join.
--
-- Counts titles per genre (a title tagged with several genres counts once in
-- each), then divides by the sum of those genre counts across the year. So the
-- percentages are each genre's share of the year's genre tags and always sum
-- to 100 -- they are NOT share of distinct films, and NOT revenue share.
-- The chart is labeled "Genre mix" accordingly.
--
-- Years with fewer than 20 releases are excluded: a 1-5 title year produces
-- 100% spikes that are sampling noise, not market structure.

DROP MATERIALIZED VIEW IF EXISTS mv_market_share CASCADE;

CREATE MATERIALIZED VIEW mv_market_share AS
WITH yearly_genre AS (
    SELECT
        t.release_year AS year,
        g.name         AS genre,
        count(DISTINCT t.title_id) AS releases
    FROM titles t
    JOIN title_genres tg ON tg.title_id = t.title_id
    JOIN genres g        ON g.genre_id = tg.genre_id
    WHERE t.release_year IS NOT NULL
    GROUP BY t.release_year, g.name
),
shares AS (
    SELECT
        year,
        genre,
        releases,
        sum(releases) OVER (PARTITION BY year) AS total_releases,
        round(releases::numeric / sum(releases) OVER (PARTITION BY year) * 100, 2)
            AS market_share_pct
    FROM yearly_genre
)
SELECT
    year,
    genre,
    releases,
    total_releases,
    market_share_pct
FROM shares
WHERE total_releases >= 20;

CREATE UNIQUE INDEX IF NOT EXISTS ux_mv_market_share ON mv_market_share (year, genre);
