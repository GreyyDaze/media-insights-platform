Here are both views: **the current architecture as it exists in the repo**, then **the production (cloud-deployed) architecture**. Each is drawn top-down and numbered so it reads in order.

---


# 1. Current architecture (what's in the repo today)


This is the logical architecture — every component, and the two request paths (dashboard reads + AI ask) plus the batch ETL path.


```
                          ┌───────────────────────────────────────────────┐
                          │              DATA SOURCES                     │
                          │  Kaggle CSV  │  TMDB API  │  Synthetic gen    │
                          └───────────────────────┬───────────────────────┘
                                                  │
   ═══════════════════════════════════════════════▼═══════════════════════════
   LAYER 1 — ETL BATCH JOB  (pipeline/insights_etl)   [runs as a CLI]
   ═══════════════════════════════════════════════════════════════════════════
        extract/                 transform/                    load/
   ┌─────────────────┐   ┌───────────────────────┐   ┌──────────────────────┐
   │ local_csv       │   │ normalize()           │   │ postgres.py (COPY /  │
   │ kaggle          │──►│  → 5 tables:          │──►│   upsert)            │
   │ tmdb (sync)     │   │    titles             │   │ bigquery.py (optional│
   │ synthetic       │   │    genres             │   │   if GCP_PROJECT)    │
   │ ratings (rollup)│   │    title_genres       │   └──────────┬───────────┘
   └─────────────────┘   │    credits            │              │
                         │    ratings_daily      │   build 8 materialized
                         └───────────────────────┘   views (sql/mv/*.sql)
                                                  │
   ═══════════════════════════════════════════════▼═══════════════════════════
   LAYER 2 — STORAGE
   ═══════════════════════════════════════════════════════════════════════════
        ┌──────────────────────────────────────┐    ┌────────────────────────┐
        │ PostgreSQL (serving)                 │    │ BigQuery (warehouse,   │
        │  5 base tables                       │    │  optional mirror)      │
        │  + 8 materialized views              │    └────────────────────────┘
        │  + sync_state (cursor)               │
        │  + v_titles view                     │
        └───────────────────┬──────────────────┘
                            │ SQL (read-only, parameterized)
   ═════════════════════════▼══════════════════════════════════════════════════
   LAYER 3 — BACKEND API  (backend/insights_api)   [FastAPI, one process]
   ═══════════════════════════════════════════════════════════════════════════
        routers/                         services/
   ┌────────────────────┐        ┌───────────────────────────────────────────┐
   │ /api/health        │        │ analytics.py → query_view() (whitelisted)  │
   │ /api/overview      │        │ nl2sql/ (AI pipeline):                     │
   │ /api/trends/*      │◄──────►│   semantic → retrieval → generation →      │
   │ /api/top-items/*   │        │   validator (sqlglot) → execute → summary  │
   │ /api/drill-down/*  │        │   → confidence                            │
   │ /api/ask           │        └───────────────────────────────────────────┘
   └─────────┬──────────┘                        │
             │ cache.py (Redis, else memory)     │ LLM call (if key set)
             ▼                                   ▼
        ┌─────────────┐                    ┌──────────────────┐
        │ Redis cache │                    │ Groq / OpenAI-   │
        │ (or memory) │                    │ compatible API   │
        └─────────────┘                    └──────────────────┘


   ═════════════════════════▼══════════════════════════════════════════════════
   LAYER 4 — FRONTEND  (frontend/)   [React + TS + Vite SPA]
   ═══════════════════════════════════════════════════════════════════════════
        App.tsx (filter state)
          ├── Sidebar → 4 routes: Overview │ Composition │ Titles │ Ask AI
          ├── FilterBar (genres + year range) → part of every query key
          ├── LazySection (IntersectionObserver) → below-fold panels fetch on scroll
          ├── charts/ (Recharts): GenreROI, MarketShare, Seasonal, BudgetCohort
          ├── TitlesTable (sortable, virtualized)
          └── ask/AskAIPanel → SQL │ chart │ summary │ confidence │ assumptions
```


### Ordered request flows


**A. Dashboard read path**
1. Browser loads SPA (Vercel/local).
2. `FilterBar` change updates `App.tsx` state.
3. TanStack Query key changes → refetch.
4. `GET /api/trends/*` hits FastAPI.
5. Router → `query_view()` (bound params, whitelisted columns).
6. Postgres materialized view returns rows.
7. Response cached in Redis (TTL 300s), returned as `{columns, rows, row_count, cached}`.
8. Recharts renders.


**B. AI ask path**
1. User submits a question → `POST /api/ask`.
2. **Semantic layer** resolves business terms → assumptions.
3. **Retrieval (RAG)** pulls schema/glossary/examples (metadata only).
4. **Generation** → LLM returns strict JSON `{sql, assumptions, chart_type}`.
5. **Guardrails** (`sqlglot`): SELECT-only, allow-listed tables/cols, inject `LIMIT`, cap depth.
6. **Execute** validated SQL read-only against Postgres → real rows.
7. **Grounded summary** (LLM sees only the rows).
8. **Confidence** computed deterministically from query shape + result.
9. Response → chat bubble (SQL, chart, summary, badge, assumptions).


**C. ETL batch path**
1. Triggered (CLI / scheduler).
2. extract → transform (5 normalized tables) → load (COPY + BigQuery optional).
3. Build/refresh the 8 materialized views.


---


# 2. Production architecture (cloud-deployed)


Same logical layers, but each piece runs on a managed service, deployable **independently**. This is the target from `docs/cloud-setup.md`.


```
                         ┌──────────────────────────────────────┐
                         │   DATA SOURCES (external)             │
                         │   Kaggle dump  │  TMDB REST API       │
                         └────────────────────────┬─────────────┘
                                                  │ HTTPS
   ═══════════════════════════════════════════════▼═══════════════════════════
   ETL RUNTIME — GitHub Actions (.github/workflows/etl.yml)  [scheduled batch]
   ═══════════════════════════════════════════════════════════════════════════
        cron: 0 6 1 * *  →  python -m insights_etl sync + refresh
        auth: Workload Identity (no key) or service-account secret
             │
             ▼ writes
   ═══════════════════════════════════════════════════════════════════════════
   DATA STORES (managed)
   ═══════════════════════════════════════════════════════════════════════════
      ┌───────────────────────┐        ┌───────────────────────────┐
      │ Neon (Postgres)       │        │ Google BigQuery (optional)│
      │  base tables + 8 MVs  │        │  full analytical mirror   │
      │  SSL required         │        │  sandbox: no billing      │
      └───────────┬───────────┘        └───────────────────────────┘
                  │ SQL (read-only)
   ═══════════════▼═══════════════════════════════════════════════════════════
   BACKEND — FastAPI Cloud   (https://media-insights-platform-backend.fastapicloud.dev)
   ═══════════════════════════════════════════════════════════════════════════
      FastAPI app (insights_api.main:app)
        env: DATABASE_URL, REDIS_URL, OPENAI_API_KEY, OPENAI_BASE_URL,
             OPENAI_MODEL, CACHE_*, API_CORS_ORIGINS
        │ cache                      │ LLM
        ▼                            ▼
   ┌──────────────────┐     ┌──────────────────┐
   │ Upstash (Redis)  │     │ Groq API          │
   │ rediss://        │     │ gpt-oss-120b      │
   └──────────────────┘     └──────────────────┘
        ▲
        │ REST (JSON), CORS = Vercel origin
   ═════▼═════════════════════════════════════════════════════════════════════
   FRONTEND — Vercel   (https://media-insights-platform.vercel.app)
   ═══════════════════════════════════════════════════════════════════════════
      Static React SPA build (Vite) + SPA rewrites
        env at build: VITE_API_BASE_URL = FastAPI Cloud URL
        ▲
        │ HTTPS (browser)
   ┌────┴──────────┐
   │  End users     │
   └───────────────┘


   ═══════════════════════════════════════════════════════════════════════════
   CI/CD (GitHub Actions)
     ci.yml   → lint + test + typecheck + build (push/PR)
     api.yml  → build Docker image + smoke-test /api/health
     web.yml  → vercel build + deploy
     etl.yml  → monthly sync + refresh (deploy target written above)
   ═══════════════════════════════════════════════════════════════════════════
```


### Production deployment order (build data → API → frontend)


1. **Data store first** — Neon Postgres (SSL URL), create it empty.
2. **Load data** — run the ETL (locally or via Actions) against Neon; builds tables + MVs.
3. **Cache** — Upstash Redis TLS URL.
4. **LLM** — Groq key + base URL + model.
5. **API** — `fastapi cloud deploy`, then `fastapi cloud env set` all runtime vars (`--secret` for creds).
6. **Frontend** — `vercel --prod` with `VITE_API_BASE_URL` = the API URL.
7. **CORS last** — set `API_CORS_ORIGINS` = the final Vercel URL (needs the frontend URL).
8. **BigQuery (optional)** — create dataset (expiry = never), give the ETL runner credentials, add `--target bigquery`.


### What runs where (one-line map)


| Component | Local dev | Production |
|---|---|---|
| ETL | your machine (`make`) | GitHub Actions `etl.yml` (scheduled) |
| Postgres | Docker `:5432` | Neon |
| Redis | Docker `:6379` | Upstash |
| API | `make api` (`:8000`) | FastAPI Cloud |
| Frontend | Vite `:5173` | Vercel |
| LLM | Groq (or any OpenAI-compatible) | Groq |
| BigQuery | `gcloud auth` (optional) | GCP sandbox (optional) |


---


## The one structural fact that ties it together


It's a **monorepo but a poly-deploy**: the code lives together in one repo, yet each layer deploys as its own service — Vercel (frontend), FastAPI Cloud (backend), a scheduled job (pipeline), managed data stores. They communicate only over **HTTPS/SQL contracts** (REST JSON, connection strings), never by direct process coupling. That's why the env files and CORS wiring matter: they are the seams between the independently deployed parts.
