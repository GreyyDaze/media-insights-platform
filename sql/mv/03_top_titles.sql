-- mv_top_titles  |  endpoint: /api/top-items/titles
-- Technique: CTE + HAVING (genre must have enough rated titles) + two window ranks
-- (ROW_NUMBER within genre, RANK overall). Balances rating against volume.

DROP MATERIALIZED VIEW IF EXISTS mv_top_titles CASCADE;

CREATE MATERIALIZED VIEW mv_top_titles AS
WITH eligible AS (
    SELECT
        t.title_id,
        t.title,
        t.release_year,
        t.rating,
        t.vote_count,
        g.name AS genre
    FROM titles t
    JOIN title_genres tg ON tg.title_id = t.title_id
    JOIN genres g        ON g.genre_id = tg.genre_id
    WHERE t.vote_count >= 100
      AND t.rating IS NOT NULL
),
well_populated_genres AS (
    SELECT genre
    FROM eligible
    GROUP BY genre
    HAVING count(*) >= 20
)
SELECT
    e.genre,
    e.title_id,
    e.title,
    e.release_year,
    e.rating,
    e.vote_count,
    row_number() OVER (
        PARTITION BY e.genre ORDER BY e.rating DESC, e.vote_count DESC
    ) AS rank_in_genre,
    rank() OVER (
        ORDER BY e.rating DESC, e.vote_count DESC
    ) AS global_rank
FROM eligible e
JOIN well_populated_genres w ON w.genre = e.genre
ORDER BY e.rating DESC, e.vote_count DESC
LIMIT 1000;

CREATE UNIQUE INDEX IF NOT EXISTS ux_mv_top_titles ON mv_top_titles (genre, title_id);
