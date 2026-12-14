-- mv_top_titles  |  endpoint: /api/top-items/titles
-- Technique: Bayesian weighted rating (IMDb-style) to stop low-volume titles
-- from topping the charts, plus CTE + HAVING (genre must be well populated)
-- and two window ranks (ROW_NUMBER within genre, RANK overall).
--
-- No LIMIT here: a global row cap silently starves small genres (a 1,000-row
-- cap left Documentary with 1 of its 372 eligible titles). Consumers page and
-- limit per request instead.
--
-- weighted = v/(v+m) * rating + m/(v+m) * mean_rating
-- where m = 1000 votes of prior weight. A 9.1 on 475 votes lands around 6.9,
-- behind an 8.5 on 25,000 votes, which is how a credible "best title" list
-- should behave.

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
prior AS (
    SELECT avg(rating) AS mean_rating FROM eligible
),
well_populated_genres AS (
    SELECT genre
    FROM eligible
    GROUP BY genre
    HAVING count(*) >= 20
),
scored AS (
    SELECT
        e.*,
        (e.vote_count::numeric / (e.vote_count + 1000)) * e.rating
            + (1000::numeric / (e.vote_count + 1000)) * p.mean_rating AS weighted_rating
    FROM eligible e
    CROSS JOIN prior p
)
SELECT
    s.genre,
    s.title_id,
    s.title,
    s.release_year,
    s.rating,
    s.vote_count,
    round(s.weighted_rating, 2) AS weighted_rating,
    row_number() OVER (
        PARTITION BY s.genre ORDER BY s.weighted_rating DESC, s.vote_count DESC
    ) AS rank_in_genre,
    rank() OVER (
        ORDER BY s.weighted_rating DESC, s.vote_count DESC
    ) AS global_rank
FROM scored s
JOIN well_populated_genres w ON w.genre = s.genre;

CREATE UNIQUE INDEX IF NOT EXISTS ux_mv_top_titles ON mv_top_titles (genre, title_id);
