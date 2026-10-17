-- ---------------------------------------------------------------------------
-- Media Insights Platform - PostgreSQL schema (serving layer)
--
-- Normalized model. The analytical dashboard reads from materialized views
-- built on top of these tables (added in Phase 2). Idempotent: safe to re-run.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS genres (
    genre_id  INTEGER PRIMARY KEY,
    name      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS titles (
    title_id            BIGINT PRIMARY KEY,
    title               TEXT,
    type                TEXT,
    release_date        DATE,
    release_year        SMALLINT,
    budget              BIGINT,
    revenue             BIGINT,
    rating              NUMERIC(3,1),
    vote_count          BIGINT,
    runtime             SMALLINT,
    language            TEXT,
    production_company  TEXT
);

CREATE TABLE IF NOT EXISTS title_genres (
    title_id  BIGINT  NOT NULL REFERENCES titles(title_id) ON DELETE CASCADE,
    genre_id  INTEGER NOT NULL REFERENCES genres(genre_id),
    PRIMARY KEY (title_id, genre_id)
);

CREATE TABLE IF NOT EXISTS credits (
    credit_id    BIGINT PRIMARY KEY,
    title_id     BIGINT NOT NULL REFERENCES titles(title_id) ON DELETE CASCADE,
    person_name  TEXT NOT NULL,
    role         TEXT,
    department   TEXT
);

CREATE TABLE IF NOT EXISTS ratings_daily (
    title_id      BIGINT NOT NULL REFERENCES titles(title_id) ON DELETE CASCADE,
    rating_date   DATE   NOT NULL,
    avg_rating    NUMERIC(4,2),
    vote_count    INTEGER,
    PRIMARY KEY (title_id, rating_date)
);

-- --- Sync state (incremental ingestion bookkeeping) ------------------------
-- Tiny key/value table holding cursors like the last successful TMDB sync
-- date. Lives in the serving layer so the scheduled refresh job and local runs
-- share the same cursor without a separate state store.
CREATE TABLE IF NOT EXISTS sync_state (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- --- Indexes for common analytical filters / joins -------------------------
CREATE INDEX IF NOT EXISTS idx_titles_release_year ON titles (release_year);
CREATE INDEX IF NOT EXISTS idx_titles_rating       ON titles (rating);
CREATE INDEX IF NOT EXISTS idx_title_genres_genre  ON title_genres (genre_id);
CREATE INDEX IF NOT EXISTS idx_credits_title       ON credits (title_id);
CREATE INDEX IF NOT EXISTS idx_credits_person      ON credits (person_name);
CREATE INDEX IF NOT EXISTS idx_credits_dept_role   ON credits (department, role);
CREATE INDEX IF NOT EXISTS idx_ratings_daily_date  ON ratings_daily (rating_date);

-- --- Convenience view: titles with their genres as an array ----------------
-- Matches the PRD's `titles.genre[]` access pattern so downstream SQL can
-- treat genres as a single denormalized column when convenient.
CREATE OR REPLACE VIEW v_titles AS
SELECT
    t.title_id,
    t.title,
    t.type,
    t.release_date,
    t.release_year,
    t.budget,
    t.revenue,
    t.rating,
    t.vote_count,
    t.runtime,
    t.language,
    t.production_company,
    COALESCE(
        array_agg(g.name ORDER BY g.name) FILTER (WHERE g.genre_id IS NOT NULL),
        '{}'
    ) AS genres
FROM titles t
LEFT JOIN title_genres tg ON tg.title_id = t.title_id
LEFT JOIN genres g        ON g.genre_id = tg.genre_id
GROUP BY t.title_id;
