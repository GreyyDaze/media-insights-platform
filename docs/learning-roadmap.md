# The "Media Insights Platform" Learning Playlist

Below is a full YouTube-style playlist: **Part 1** (roles this prepares you for), **Part 2** (what the project teaches), **Part 3** (zero → repo-ready roadmap in episodes), and **Part 4** (advanced tracks for everything the repo does *not* cover). Each episode lists a prerequisite and *why it matters for this repo*.


---


## PART 1 — Roles This Project Prepares You For


| Role | Why this repo maps to it |
|---|---|
| **Full-Stack Engineer (data/product)** | React+TS frontend → FastAPI backend → Postgres, end to end |
| **Backend Engineer (Python)** | FastAPI, DI, typed config, error handling, caching, read-only DB access |
| **Data Engineer** | Extract→Transform→Load, pandas, COPY bulk loads, incremental sync, idempotency |
| **Analytics Engineer / BI Developer** | 8 materialized views, window functions, CTEs, medians, cohorts |
| **AI/LLM Product Engineer** | Grounded NL→SQL, RAG over metadata, guardrails, deterministic confidence |
| **Platform / DevOps-adjacent Engineer** | Docker, docker-compose, GitHub Actions, Vercel/FastAPI Cloud/Neon/Upstash |
| **Cloud Data Engineer (junior-mid)** | BigQuery mirror, GCP, warehouse modeling |


Core signal: a **data-intensive full-stack engineer who can safely put an LLM in a product.**


---


## PART 2 — What This Project Teaches (learning outcomes)


- Analytical SQL: window functions (`LAG`, `RANK`, `ROW_NUMBER`, `NTILE`), CTEs, ordered-set aggregates, `FILTER`/`CASE`, self-joins.
- Warehouse modeling: normalization (5 tables) + denormalized pre-aggregation (views).
- ETL engineering: pluggable sources, contracts, data-quality counting, bounded-memory processing of 26M rows.
- Incremental ingestion: cursors, upsert vs reload, idempotency.
- Backend architecture: dependency injection, read-only transactions, graceful cache degradation, typed schemas.
- Frontend architecture: server-state caching, query keys tied to filters, viewport-aware lazy loading, virtualized tables.
- LLM engineering done safely: strict-JSON contracts, SQL AST validation with `sqlglot`, read-only execution, grounded summarization, deterministic confidence, offline fallback.
- Production readiness: pytest + Vitest, ruff/eslint, CI/CD, containers, cloud deployment.


---


## PART 3 — Zero → Repo-Ready Roadmap


### Season 0 — Setup & Mental Model
- **Ep 1 — Install the toolkit** (prereq: none): Python 3.12, Node 22, Docker, Git, VS Code.
- **Ep 2 — How to read any codebase** (prereq: Ep 1): README → architecture → entry points → tests.
- **Ep 3 — What we're building** (prereq: Ep 2): read `docs/prd.md` + the README architecture diagram.


### Season 1 — Python Foundations
- **Ep 4 — Python syntax, types, functions** (prereq: Ep 1).
- **Ep 5 — Modules, packages, virtualenvs, `pip install -e`** (prereq: Ep 4): why `pyproject.toml` defines two packages.
- **Ep 6 — Dataclasses, type hints, enums, `Protocol`** (prereq: Ep 5): used everywhere (`ViewSpec`, `Retriever`).
- **Ep 7 — Errors, logging, context managers** (prereq: Ep 6): `errors.py`, logging setup.
- **Ep 8 — Pydantic + pydantic-settings** (prereq: Ep 6): the config layer and the JSON contract.


### Season 2 — Data Handling with pandas
- **Ep 9 — DataFrames, dtypes, nullability** (prereq: Ep 6).
- **Ep 10 — Reading CSVs (incl. chunked)** (prereq: Ep 9): `ratings.py` streams 26M rows.
- **Ep 11 — Group-by, aggregation, memory discipline** (prereq: Ep 10): `rating_sum`+`count` trick.
- **Ep 12 — Defensive parsing (JSON columns)** (prereq: Ep 9): `safe_parse` in `normalize.py`.
- **Ep 13 — Parquet & PyArrow basics** (prereq: Ep 9): `data/processed/*.parquet`.


### Season 3 — SQL: Foundations → Analytical
- **Ep 14 — SELECT, JOIN, GROUP BY, HAVING** (prereq: none).
- **Ep 15 — CTEs (WITH)** (prereq: Ep 14).
- **Ep 16 — Window functions: `RANK`, `ROW_NUMBER`, `LAG`, `SUM() OVER`** (prereq: Ep 15): 6 of the 8 views.
- **Ep 17 — Ordered-set aggregates: `percentile_cont`, median** (prereq: Ep 16): `mv_genre_roi`.
- **Ep 18 — `NTILE`, conditional aggregation, date functions** (prereq: Ep 16): cohorts + seasonal.
- **Ep 19 — Materialized views, indexes, `REFRESH ... CONCURRENTLY`** (prereq: Ep 15): `sql/mv/*`, `migrations.py`.
- **Ep 20 — `EXPLAIN ANALYZE` & reading query plans** (prereq: Ep 19): the `insights_etl explain` command.


### Season 4 — PostgreSQL in Practice
- **Ep 21 — Schema design, PKs, FKs, constraints** (prereq: Ep 14): `postgres_schema.sql`.
- **Ep 22 — `COPY` bulk loading, transactions** (prereq: Ep 21): `load/postgres.py`.
- **Ep 23 — Upsert (`INSERT ... ON CONFLICT`) & temp tables** (prereq: Ep 22): `_merge_dimension`.
- **Ep 24 — Read-only transactions & statement timeouts** (prereq: Ep 22): `db.py`.


### Season 5 — ETL / Data Engineering
- **Ep 25 — Extract→Transform→Load pattern** (prereq: Ep 11, Ep 21): `cli.py`.
- **Ep 26 — Pluggable extractors / factory pattern** (prereq: Ep 6): `extract/factory.py`.
- **Ep 27 — Contracts & data quality** (prereq: Ep 8): `schemas.py`, `QualityReport`.
- **Ep 28 — Normalization & referential integrity** (prereq: Ep 23): `normalize.py`.
- **Ep 29 — Incremental sync, cursors, idempotency** (prereq: Ep 22, Ep 24): `sync.py`, `state.py`.
- **Ep 30 — Hitting a real API with retries** (prereq: Ep 7): `extract/tmdb.py`.


### Season 6 — Backend with FastAPI
- **Ep 31 — HTTP, REST, JSON basics** (prereq: Ep 7).
- **Ep 32 — FastAPI first app, routing, path/query params** (prereq: Ep 31).
- **Ep 33 — Pydantic request/response models** (prereq: Ep 8, Ep 32): `schemas.py`.
- **Ep 34 — Dependency injection & app lifespan** (prereq: Ep 32): `deps.py`, `main.py`.
- **Ep 35 — CORS, exception handlers, structured errors** (prereq: Ep 32): `errors.py`.
- **Ep 36 — SQLAlchemy engine & connection pooling** (prereq: Ep 24).
- **Ep 37 — Redis caching + graceful fallback** (prereq: Ep 32): `cache.py`.


### Season 7 — Frontend: JS/TS → React → Data Viz
- **Ep 38 — JavaScript/TypeScript essentials** (prereq: none).
- **Ep 39 — TypeScript types, generics, unions** (prereq: Ep 38): `api/types.ts`, `Filters`.
- **Ep 40 — React: components, props, state, hooks** (prereq: Ep 39).
- **Ep 41 — Vite project structure & env vars** (prereq: Ep 40): `vite.config.ts`, `VITE_API_BASE_URL`.
- **Ep 42 — React Router** (prereq: Ep 40): 4 pages in `App.tsx`.
- **Ep 43 — TanStack Query: server state & query keys** (prereq: Ep 40): `api/hooks.ts`.
- **Ep 44 — Recharts line/bar/area basics** (prereq: Ep 40): `components/charts/*`.
- **Ep 45 — IntersectionObserver & viewport-aware loading** (prereq: Ep 40): `LazySection.tsx`.
- **Ep 46 — Virtualized large tables** (prereq: Ep 43): `@tanstack/react-virtual` in `TitlesTable`.


### Season 8 — LLM Product Engineering (the star)
- **Ep 47 — How LLMs work (tokens, prompts, JSON mode)** (prereq: Ep 8).
- **Ep 48 — Calling an OpenAI-compatible API over httpx** (prereq: Ep 31): `client.py`.
- **Ep 49 — Structured output & strict-JSON contracts** (prereq: Ep 33): `generation.py`.
- **Ep 50 — RAG over metadata only** (prereq: Ep 33): `documents.py`, `retrieval.py`.
- **Ep 51 — Embeddings & feature hashing** (prereq: Ep 50): `embedding.py`.
- **Ep 52 — Semantic layer / business glossary** (prereq: Ep 47): `semantic.py`.
- **Ep 53 — SQL parsing & AST guardrails with `sqlglot`** (prereq: Ep 16): `validator.py`.
- **Ep 54 — Grounded summarization (no hallucinated numbers)** (prereq: Ep 48).
- **Ep 55 — Deterministic confidence scoring** (prereq: Ep 53): `confidence.py`.
- **Ep 56 — Orchestrating the whole pipeline** (prereq: Ep 49–55): `pipeline.py`.


### Season 9 — Testing
- **Ep 57 — pytest fundamentals** (prereq: Ep 4).
- **Ep 58 — Test doubles: fakes & in-memory backends** (prereq: Ep 57): `HeuristicClient`, `InMemoryRetriever`.
- **Ep 59 — Integration tests gated by env** (prereq: Ep 57): `test_postgres_integration.py`.
- **Ep 60 — Vitest + React Testing Library** (prereq: Ep 40): `*.test.tsx`.


### Season 10 — Docker, CI/CD & Deploy
- **Ep 61 — Dockerfiles & images** (prereq: Ep 5).
- **Ep 62 — docker-compose multi-service** (prereq: Ep 61): Postgres + Redis + API.
- **Ep 63 — GitHub Actions: lint→test→build** (prereq: Ep 57, Ep 60): `ci.yml`.
- **Ep 64 — Deploy: Vercel, FastAPI Cloud, Neon, Upstash** (prereq: Ep 62): `docs/cloud-setup.md`.


### Season 11 — Read This Repo Module by Module
- Follow **`docs/study-plan.md`** end to end: Flow A (A1→A7) → Flow B (B2→B3) → Flow C (C1→C2).
- **Final Ep — Rebuild it yourself**: run `make setup` → `load-data-synthetic` → `docker compose up` → ask the AI a question.


---


## PART 4 — Advanced Tracks (What the Project Does NOT Cover)


These are the gaps between this MVP and the roles above. Same playlist format, ordered by how commonly they appear in the target job descriptions.


### Track A — Data Engineering at Scale
- **Adv 1 — Apache Spark / PySpark** (this repo uses pandas, which doesn't scale past a single machine).
- **Adv 2 — Workflow orchestration: Airflow / Dagster / Prefect** (the repo uses GitHub Actions cron + a CLI).
- **Adv 3 — dbt** (the repo hand-writes SQL views; dbt formalizes transformations, tests, lineage).
- **Adv 4 — Lakehouse / table formats: Delta, Iceberg, Hudi**.
- **Adv 5 — Streaming: Kafka, Kinesis, Flink** (this project is batch-only).
- **Adv 6 — Data quality frameworks: Great Expectations, Soda, dbt tests** (repo only counts dropped rows).
- **Adv 7 — CDC & exactly-once ingestion: Debezium, Kafka Connect**.


### Track B — Cloud & Warehouse Depth
- **Adv 8 — Snowflake** (JD nice-to-have; not in repo).
- **Adv 9 — BigQuery deep dive** (repo only mirrors; no partitioning/clustering/cost modeling).
- **Adv 10 — AWS equivalents: Redshift, Glue, S3, Lambda, RDS**.
- **Adv 11 — Infrastructure as Code: Terraform / Pulumi**.
- **Adv 12 — Kubernetes & Helm** (explicitly out of scope in the PRD).
- **Adv 13 — Serverless & managed orchestration (Cloud Run, ECS, Cloud Functions)**.


### Track C — Backend & Distributed Systems
- **Adv 14 — AuthN/AuthZ: OAuth2, JWT, sessions** (repo is authless by design).
- **Adv 15 — Multi-tenancy & row-level security**.
- **Adv 16 — Message queues: RabbitMQ, SQS, Celery/Redis** (no async jobs in repo).
- **Adv 17 — Event-driven architecture & CQRS**.
- **Adv 18 — API design: versioning, pagination, rate limiting, OpenAPI depth**.
- **Adv 19 — gRPC & GraphQL**.
- **Adv 20 — Caching strategies at scale: cache stampede, invalidation, CDN** (repo uses a simple TTL).
- **Adv 21 — SQL performance tuning: indexes, partitioning, denormalization, connection tuning**.


### Track D — Observability & Reliability
- **Adv 22 — Structured logging, tracing, OpenTelemetry** (repo has basic logging).
- **Adv 23 — Metrics & dashboards: Prometheus, Grafana, Datadog**.
- **Adv 24 — Error tracking: Sentry**.
- **Adv 25 — SLOs, alerting, incident response**.
- **Adv 26 — Load testing: k6, Locust** (repo has no perf tests).


### Track E — AI/ML Deeper
- **Adv 27 — Prompt engineering & evaluation harnesses (evals)** (repo tests the pipeline, not answer quality).
- **Adv 28 — Fine-tuning & distillation** (PRD explicitly rejects it for this MVP).
- **Adv 29 — Vector databases in production: pgvector tuning, Pinecone, Weaviate** (repo uses pgvector optionally).
- **Adv 30 — Agentic workflows & tool calling** (repo is a single-shot translator).
- **Adv 31 — Guardrails frameworks: NeMo Guardrails, Guardrails AI**.
- **Adv 32 — Responsible AI: bias, PII, data governance, audit trails**.
- **Adv 33 — LLM cost/latency optimization: caching, small models, batching**.
- **Adv 34 — MLOps: model registry, serving, monitoring, drift**.


### Track F — Frontend Depth
- **Adv 35 — Next.js / SSR / RSC** (repo is a Vite SPA).
- **Adv 36 — Advanced state: Zustand, Redux Toolkit, XState**.
- **Adv 37 — Accessibility at scale & design systems**.
- **Adv 38 — Bundle optimization, code splitting, web performance**.
- **Adv 39 — WebSockets / realtime dashboards**.
- **Adv 40 — Cross-filtering & drill-down UX at enterprise scale**.


### Track G — Other Ecosystems Named in the JD (intentionally skipped)
- **Adv 41 — Java + Spring Boot**.
- **Adv 42 — C# / .NET / ASP.NET / WCF**.
- **Adv 43 — Oracle & legacy modernization**.
- **Adv 44 — Jenkins / GitLab CI alternatives**.


### Track H — Engineering Craft & Career
- **Adv 45 — System design interviews (scaling a data product)**.
- **Adv 46 — Code review, RFCs, technical writing**.
- **Adv 47 — Agile / ticket-driven delivery, estimation**.
- **Adv 48 — Portfolio, README storytelling, demo videos (callback to the repo's own README)**.
