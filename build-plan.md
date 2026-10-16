# Build Plan: Media Insights Platform MVP

> Source of truth: [prd.md](./prd.md)
> 7 phases. Sequential. Each phase ends in something runnable or verifiable.

---

## Phase 1 — Data Foundation

**Goal:** Get real data into BigQuery + PostgreSQL with a repeatable pipeline.

- Acquire TMDB dataset (Kaggle CSV dump + optional API top-up)
- Build ETL script: download → clean → normalize → `titles`, `credits`, `ratings_daily`, `genres`
- Load full dataset (2M+ rows) into BigQuery
- Mirror pre-aggregated subset into PostgreSQL
- Create a `schema.sql` / migration for PostgreSQL
- Write `docs/data-model.md` documenting tables, columns, types, row counts

**Deliverable:** `make load-data` produces both stores; row counts verified in each.
**Exit criteria:** Sample SQL runs in both BigQuery console and `psql`.

---

## Phase 2 — Analytical SQL Layer

**Goal:** The 8 PRD queries as materialized views + a SQL library, proven correct.

- Write the 8 analytical queries from PRD §4 (window funcs, CTEs, `LAG`, `NTILE`, `ROW_NUMBER`, conditional agg, self-join)
- Materialize each as a PostgreSQL materialized view for dashboard speed
- Add `EXPLAIN ANALYZE` notes for each query (perf evidence)
- Build a small query-runner module + tests that assert column shape and non-empty results on seed data
- Document each query with the technique it demonstrates

**Deliverable:** `sql/` folder with 8 queries + `sql/migrations/` for MVs; `docs/sql-notes.md`.
**Exit criteria:** All 8 run against BigQuery and return correct results on known rows.

---

## Phase 3 — FastAPI Backend + Redis Cache

**Goal:** 6-8 endpoints serving analytical data behind a cache, plus the `/api/ask` AI endpoint.

- Scaffold FastAPI app (routers, settings, structured logging, error handlers)
- Endpoints: `/api/health`, `/api/overview`, `/api/trends/*`, `/api/top-items/*`, `/api/drill-down/*`
- Redis caching layer for expensive endpoints (TTL 5 min), cache-key strategy
- `/api/ask`: NL → schema-constrained SQL → **validation layer** (sqlglot: SELECT-only, table/column existence, inject `LIMIT 1000`, subquery depth cap) → BigQuery read-only execution → grounded LLM summary → confidence score
- Pydantic response models; query-param validation
- pytest: API contract tests + SQL validation tests + AI guardrail tests (incl. `DROP TABLE` rejection)

**Deliverable:** `docker-compose up` runs API + PostgreSQL + Redis; `/docs` lists all endpoints.
**Exit criteria:** 12+ pytest tests pass; malicious `/ask` input returns clean rejection.

---

## Phase 4 — React + TypeScript Dashboard

**Goal:** The full analytical UI with filters, charts, KPI cards, and table.

- Scaffold Vite + React 18 + TypeScript; TanStack Query; Recharts
- `FilterSidebar` (year range, genre multi-select, budget range) lifting state to `App`
- Cross-filter: filter state in query keys → auto-refetch all charts
- `KPIRow` (3 stat cards)
- `GenreROIChart` (line), `MarketShareChart` (area), `SeasonalHeatmap` (grid), `BudgetCohortChart` (bar)
- `TitlesTable` (sortable, paginated, virtualized via `@tanstack/react-virtual`)
- Viewport-aware loading via IntersectionObserver on chart containers

**Deliverable:** Dashboard renders with live data from Phase 3 API.
**Exit criteria:** Changing a filter refetches all visible charts; below-fold charts don't fetch until scrolled.

---

## Phase 5 — AI Ask Panel (Frontend)

**Goal:** Wire the `/api/ask` endpoint into a trust-building UI.

- `AskAIPanel`: `QueryInput` → loading state → result
- `SQLDisplay`: syntax-highlighted, read-only
- `ResultChart`: chart type chosen dynamically from result shape
- `SummaryText` (grounded) + `ConfidenceBadge` (🟢/🟡/🔴)
- Security/governance notice + rejection state for blocked queries
- Vitest: filter state, chart render, AI panel interaction (5-8 tests)

**Deliverable:** Type a question → see SQL + chart + summary + confidence; malicious input shows rejection.
**Exit criteria:** All 5 UI sub-components render correctly across happy/rejection/empty paths.

---

## Phase 6 — Real Data & Incremental Ingestion

**Goal:** Replace synthetic demo data with real TMDB data and add an incremental,
scheduled refresh — so the repo reads like a real data product, not a school
project. **Not real-time:** strategic content decisions are driven by historical
trends (ROI by genre, seasonality, 5-year box office) and refreshed on a
monthly/quarterly cadence. Streaming/live data solves a different problem and is
out of scope.

**Recommendation:** Seed once from the Kaggle bulk dump now (speed), then add the
TMDB API sync before sharing the link (credibility). Schedule with a GitHub
Actions `schedule` workflow — not Celery Beat; Celery only earns its keep at
high-frequency/parallel ingestion, and a monthly cron in CI is free and doubles
as CI/CD evidence.

Order of work:

1. **Reconcile the numbers first.** Decide the canonical dataset sizes and fix the
   claims in `prd.md` (§2 goal, §"2M+ records") and README. Use truthful counts
   (e.g. *~45k titles / ~26M ratings*, or *millions of rows across titles,
   credits and ratings*) — never imply 2M *films*.
2. **Kaggle bulk seed.** Wire the existing `kaggle` source (`.env.example`) with
   credentials and load the full TMDB set (rounakbanik "The Movies Dataset":
   ~45k movies + credits + 26M ratings) into PostgreSQL + BigQuery. Verify row
   counts per table in both stores.
3. **Config + terms.** Add `TMDB_API_KEY` to `Settings`/`.env.example`; add TMDB
   attribution to the README (their terms require it).
4. **`insights_etl sync` command.** Incremental, idempotent API pull: cursor on
   `updated_at`, upsert by `title_id` (no duplicates on re-run), map to
   `titles`/`genres`/`credits`; handle TMDB's `budget`/`revenue` = `0` as unknown
   (not zero) so ROI stays correct.
5. **Scheduled refresh.** `.github/workflows/refresh.yml` → `on: schedule`
   (monthly) → run `sync` then rebuild/refresh the 8 materialized views against
   the target store.
6. **Tests.** Unit-test the API→model mapper and idempotency (re-run = no dupes)
   with a mocked TMDB response; keep the suite green offline.
7. **Docs.** Update `docs/data-model.md` (provenance + real row counts) and the
   README data section: *"seeded from the TMDB dataset, refreshed monthly via a
   scheduled incremental sync."*

**Deliverable:** `make load-data` seeds real TMDB data into both stores;
`insights_etl sync` + the scheduled workflow keep it fresh; docs are truthful.
**Exit criteria:** Real row counts present in Postgres and BigQuery; `sync` rerun
produces zero duplicates; scheduled workflow runs green.

---

## Phase 7 — Production Readiness & Deliverables

**Goal:** Ship the repo the way a hiring manager expects to receive it.

- Per-service deploy config: `backend/Dockerfile` (API → Cloud Run), `frontend/vercel.json` (SPA → Vercel); `docker-compose.yml` stays local-dev only
- GitHub Actions pipelines: `ci.yml` (lint → test → build) plus path-filtered `api.yml`, `web.yml`, `etl.yml`; green pipeline
- README: architecture diagram (PRD §2), 3 best SQL examples, "How the AI feature is guarded", and the **AI audit section** (accepted / rejected / review protocol) per PRD §8
- `docs/` cleanup: data model, SQL notes, architecture
- Run the PRD §10 Definition of Done checklist end-to-end
- Record the 2-minute Loom walkthrough

**Deliverable:** Public repo, green CI, complete README, Loom video.
**Exit criteria:** Every item in PRD §10 Definition of Done is checked.

---

## Cross-Cutting Rules

- **No scope creep:** PRD §7 "OUT OF SCOPE" list is a hard boundary (no auth, no K8s, no cloud deploy, no SSR).
- **Test as you go:** each phase adds its own tests; CI must stay green from Phase 3 onward.
- **AI-generated code:** always reviewed, typed (no `any`), and validated — logged for the README AI audit.
- **Definition of done is PRD §10**, not "it looks nice."
