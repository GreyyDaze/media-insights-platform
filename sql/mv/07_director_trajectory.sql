-- mv_director_trajectory  |  endpoint: /api/drill-down/director
-- Technique: ROW_NUMBER() to sequence each director's films by release date,
-- then a running (cumulative) average via a window frame.

DROP MATERIALIZED VIEW IF EXISTS mv_director_trajectory CASCADE;

CREATE MATERIALIZED VIEW mv_director_trajectory AS
WITH director_films AS (
    -- DISTINCT: a person can have several credit rows for the same film
    -- (e.g. director + second-unit director), which would otherwise count
    -- the film twice in the career sequence and skew the running average.
    SELECT DISTINCT
        c.person_name AS director,
        c.title_id,
        t.release_year,
        t.rating
    FROM credits c
    JOIN titles t ON t.title_id = c.title_id
    WHERE c.department = 'Directing'
      AND c.role = 'Director'
      AND t.rating IS NOT NULL
),
sequenced AS (
    SELECT
        director,
        title_id,
        release_year,
        rating,
        row_number() OVER (
            PARTITION BY director ORDER BY release_year, title_id
        ) AS film_index
    FROM director_films
)
SELECT
    director,
    film_index,
    title_id,
    release_year,
    rating,
    round(
        avg(rating) OVER (
            PARTITION BY director
            ORDER BY film_index
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ), 3
    ) AS career_avg_rating
FROM sequenced;

CREATE UNIQUE INDEX IF NOT EXISTS ux_mv_director_trajectory
    ON mv_director_trajectory (director, film_index);
