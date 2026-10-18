# Repo Study Plan — by user flow

There are **three real "flows"** in this project. The ETL and the read path are independent flows that meet at the database; the AI flow sits on top of the read path. So the natural learning order is: **data exists → dashboard reads it → AI queries it**, plus a cross-cutting layer around all three.


| Flow | Trigger | What it does |
|---|---|---|
| **A. Data pipeline** | `make load-data` / monthly cron | raw sources → normalized tables → materialized views |
| **B. Dashboard browsing** | user opens frontend | React → FastAPI analytics endpoints → MVs → charts |
| **C. Ask AI** | user types a question | React → FastAPI `/ask` → NL2SQL pipeline → DB → chart+summary |


---


## Orientation (before any flow) — 20 min


1. `README.md` — the map + architecture diagram
2. `docs/codebase-overview.md` — the plain-English tour
3. `docs/prd.md` — *why* each feature exists (skip section 9–10 if rushed)
4. `pyproject.toml` — the two installable packages (`insights_etl`, `insights_api`) and the scripts


Read these once, in this order. Everything below assumes you know the diagram.


---


## Flow A — Data pipeline (`pipeline/insights_etl/`)


Purpose: get messy raw data into 5 clean tables, then precompute 8 views. Read in execution order.


**Module A1 — Config & contracts**
1. `pipeline/insights_etl/config.py` — every knob, all env vars, source/target enums
2. `pipeline/insights_etl/schemas.py` — **the data contract**: 5 tables, columns, dtypes, genre reference data
3. `pipeline/insights_etl/cli.py` — the entry points (`run`, `mv`, `sync`, `refresh`, `explain`) that tie the stages together


**Module A2 — Extract** (read `base.py` then `factory.py`, then the sources)
1. `extract/base.py` — the `Extractor` interface + `RawData` shape
2. `extract/factory.py` — how a source is chosen (`auto` priority)
3. `extract/ratings.py` — the memory-bounded 26M-row rollup (most interesting)
4. `extract/local_csv.py` and `extract/kaggle.py` — the real bulk sources
5. `extract/synthetic.py` — the offline generator (why tests need no network)
6. `extract/tmdb.py` — live API client for incremental sync


**Module A3 — Transform**
1. `transform/normalize.py` — **the core**: 5 table builders, defensive JSON parsing, referential integrity, contract enforcement


**Module A4 — Load**
1. `load/postgres.py` — `COPY` full reload + upsert; PKs, FK order, date handling
2. `load/bigquery.py` — optional mirror (skim if not using GCP)


**Module A5 — Incremental sync**
1. `state.py` — the cursor in `sync_state`
2. `sync.py` — change feed → extract → normalize → upsert (idempotent)


**Module A6 — Analytics registry** (the bridge into Flow B)
1. `analytics/queries.py` — **`VIEWS` registry + safe `query_view()` runner** — this is imported by the backend, so it's a keystone file
2. `analytics/migrations.py` — builds/refreshes the MVs


**Module A7 — SQL definitions** (`sql/`)
1. `sql/ddl/postgres_schema.sql` — base tables + indexes + `v_titles`
2. `sql/mv/01_genre_roi.sql` … `08_budget_cohorts.sql` — read one at a time, matching each to its `ViewSpec`


---


## Flow B — Dashboard browsing (read path)


**Module B1 — Database views** — already covered in A7 (revisit `01_genre_roi.sql` here as the reference example).


**Module B2 — FastAPI service** (`backend/insights_api/`) — read in wiring order:
1. `main.py` — app factory + lifespan (what gets built at startup)
2. `config.py` — API settings
3. `deps.py` — dependency injection into routes
4. `routers/analytics.py` — **the read endpoints** → `get_view` → `query_view`
5. `services/analytics.py` — the `get_overview` SQL + dataset shaping
6. `db.py` — engine + read-only executor
7. `cache.py` — Redis with in-memory fallback
8. `errors.py`, `schemas.py` — error contract + Pydantic response models
9. `routers/health.py` — the probe (useful to run first)


**Module B3 — Frontend** (`frontend/src/`) — read in data-flow order:
1. `main.tsx` → `App.tsx` — providers, filter state, routes
2. `state/filters.ts` — the filter model that drives every query
3. `api/client.ts` — fetch wrapper
4. `api/types.ts` — response shapes
5. `api/hooks.ts` — **the query keys**: how filters become refetches
6. `pages/OverviewPage.tsx` (then Composition/Titles) — page composition
7. `components/LazySection.tsx` — viewport-aware mount
8. `components/panels.tsx` + `components/charts/*` — the 4 charts
9. `components/KPIRow.tsx`, `components/TitlesTable.tsx`, `components/FilterBar.tsx` — shared UI
10. `lib/*` (`format.ts`, `series.ts`, `table.ts`, `palette.ts`) — pure helpers (skim as needed)


---


## Flow C — Ask AI (the star)


**Module C1 — Backend pipeline** (`backend/insights_api/services/nl2sql/`) — read in pipeline stage order:
1. `pipeline.py` — **orchestrator**; treat it as the table of contents for this folder
2. `schema.py` — shared schema + allow-list (ties prompt to validator)
3. `semantic.py` — glossary / business-term → SQL definitions
4. `examples.py` + `documents.py` — the RAG corpus (metadata only)
5. `embedding.py` + `retrieval.py` — embedders + retrievers (memory default, pgvector optional)
6. `client.py` — LLM client + offline heuristic fallback
7. `generation.py` — the strict-JSON contract
8. `validator.py` — **the guardrail / trust boundary** (most important file of the flow)
9. `confidence.py` — deterministic scoring
10. `routers/ask.py` — the HTTP entry point


**Module C2 — Frontend Ask UI** (`frontend/src/`)
1. `pages/AskPage.tsx`
2. `components/ask/AskAIPanel.tsx` — the chat thread + rejection state
3. `components/ask/SQLDisplay.tsx` — validated SQL display
4. `components/ask/ResultChart.tsx` + `lib/askChart.ts` — chart chosen from result shape
5. `components/ask/SummaryText.tsx`, `ConfidenceBadge.tsx`, `AssumptionsList.tsx`


---


## Cross-cutting layer (read alongside, not in a flow)


1. `docs/ai-architecture.md` — read with Flow C
2. `docs/data-model.md`, `docs/sql-notes.md` — read with Flows A and B
3. `Makefile` — how tasks are actually run
4. `docker-compose.yml` — local Postgres + Redis + API
5. `.github/workflows/ci.yml` → `api.yml` → `web.yml` → `etl.yml` — lint/test/deploy for each flow
6. `tests/` — verify understanding file-by-file as you finish each module:
   - Flow A: `test_transform.py`, `test_extract.py`, `test_ratings.py`, `test_tmdb_sync.py`, `test_analytics_registry.py`
   - Flow B: `test_api.py`, `test_analytics_integration.py`, `test_postgres_integration.py`
   - Flow C: `test_semantic.py`, `test_retrieval.py`, `test_generation.py`, `test_nl2sql_validator.py`, `test_confidence.py`, `test_nl2sql_pipeline.py`


---


## Suggested single sequence (if you only do one pass)


```
README → docs/codebase-overview
 → Flow A (A1 → A2 → A3 → A4 → A6 → A7)
 → Flow B (B2 → B3)
 → Flow C (C1 → C2)
```


Rationale: the pipeline defines the data shape (`schemas.py`) and the view registry (`queries.py`) that the backend imports; the read path must exist before the AI path, since the AI pipeline ultimately executes SQL against those same views. `analytics/queries.py`, `schemas.py`, and `nl2sql/pipeline.py` are the three keystone files — if you understand those three, the rest is detail.


Want me to turn this into a checklist you can tick off, or expand any module into a deeper reading guide?
