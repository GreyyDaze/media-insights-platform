# PRD: Media Insights Platform MVP

## One-Line Definition


A **read-only analytical dashboard** over public entertainment data that lets a user explore trends visually and ask natural-language questions that get translated into validated SQL — built with FastAPI, React/TypeScript, BigQuery, PostgreSQL, and Redis.


---


## 1. Business Problems from the JD (Exact Text) → MVP Coverage


### PROBLEM 1: Data-Intensive Systems


**JD Text:**
> *"Work with relational databases and SQL to support product functionality and data-intensive systems"*
> *Nice-to-have: "Snowflake or BigQuery"*
> *Nice-to-have: "Experience with data-intensive applications, analytics, visualization, and AI-enabled products"*
> *Required: "3+ years of experience writing SQL and working with relational databases"*


**Your gap:** Resume shows transactional SQL (insert/read for app state). Zero evidence of analytical SQL — window functions, CTEs, aggregations over millions of rows. Zero BigQuery/Snowflake.


**MVP covers it?** ✅ **YES — this is the primary gap the MVP exists to close.**


| What you'll build | What it proves |
|---|---|
| Load the full TMDB dataset (~26M rows) into BigQuery | BigQuery hands-on experience |
| Mirror subset into PostgreSQL for low-latency serving | Relational DB architecture decisions at scale |
| Write 8-10 non-trivial analytical queries (window functions, CTEs, cohort analysis, ranked aggregations, time-series rollups) | "3+ years SQL" depth — quality over duration |
| Pre-aggregate materialized views for dashboard speed | Data engineering thinking |


---


### PROBLEM 2: Scalable Data Visualization


**JD Text:**
> *"Contribute to scalable data visualization experiences and continuously improve engineering practices"*
> *"Build and support modern frontend applications using React, JavaScript, and TypeScript"*


**Your gap:** You've built admin dashboards for Shopify metrics. That's CRUD-display. The client needs interactive analytical visualization — drill-downs, cross-filtering, smooth rendering over large datasets. Different architecture entirely.


**MVP covers it?** ✅ **YES**


| What you'll build | What it proves |
|---|---|
| React + TypeScript dashboard with 4-6 chart widgets | React/TS fluency in data context |
| Cross-filter interaction (click a genre → all charts update) | Analytical UX thinking |
| Viewport-aware lazy loading for chart panels | You already know this — now applied to analytics |
| 100k+ data point scatter/line chart without jank (virtualization or aggregation strategy) | "Scalable" visualization — not just "pretty" |


---


### PROBLEM 3: AI-Enabled Workflows


**JD Text:**
> *"developing, enhancing, and maintaining the client's product portfolio, including modern web applications, backend services, data-intensive systems, and AI-enabled workflows"*
> *Required: "Practical experience using AI tools throughout the software development lifecycle, including code generation, testing, debugging, and optimization"*
> *Required: "Ability to evaluate AI-generated output and identify potential quality, security, and data governance risks"*


**Your gap:** You have Vox Front AI (RAG, pgvector, LLM tool calls) — strong. But the JD asks for TWO distinct AI things: (a) AI features IN the product, and (b) AI tools in YOUR development process. Your resume only shows (a).


**MVP covers it?** ✅ **YES — both dimensions**


| What you'll build | What it proves |
|---|---|
| Natural-language → SQL feature with schema validation, read-only enforcement, row-limit guardrails, and confidence scoring | AI-enabled product feature with governance |
| LLM-generated insight summary grounded in the actual query result (not hallucinated) | Responsible AI — non-hallucinating output |
| README section: "AI tools I used to build this, what I accepted, what I rejected, and why" with specific examples | AI-augmented development workflow + evaluation ability |


---


### PROBLEM 4: Backend Services & RESTful APIs


**JD Text:**
> *"Develop and integrate backend services, RESTful APIs, and data-driven applications"*
> *Required: "5+ years of professional experience developing production software using Java, Python, JavaScript/TypeScript, or another modern backend language"*


**Your gap:** You already have this (FastAPI, Django). The gap is framing — your resume reads frontend-heavy. The MVP rebalances the narrative.


**MVP covers it?** ✅ **YES — reinforces existing strength in the right context**


| What you'll build | What it proves |
|---|---|
| FastAPI service with 6-8 endpoints serving analytical data | Python backend fluency |
| Redis caching layer for expensive queries (<300ms response target) | Performance-aware API design |
| Query parameter validation, error handling, structured logging | Production-grade engineering |


---


### PROBLEM 5: Testing, CI/CD, Production Readiness


**JD Text:**
> *"Write and maintain automated unit, integration, and API tests"*
> *"Participate in code reviews, documentation, CI/CD workflows, and production readiness activities"*
> *Nice-to-have: "Docker, Kubernetes, Helm, GitHub Actions, Jenkins, or equivalent technologies"*
> *Nice-to-have: "Experience with CI/CD and production deployment practices"*
> *Nice-to-have: "Google Cloud Platform (GCP) or AWS"*


**Your gap:** You already have this. The MVP just needs to not skip it.


**MVP covers it?** ✅ **YES — but keep it minimal**


| What you'll build | What it proves |
|---|---|
| pytest for API + SQL query validation (10-15 tests) | Backend testing |
| Vitest for critical frontend interactions (5-8 tests) | Frontend testing |
| Dockerfile + docker-compose (FastAPI + PostgreSQL + Redis) | Containerization |
| GitHub Actions: lint → test → build | CI pipeline |


---


### PROBLEMS THE MVP DOES NOT COVER (and shouldn't try to)


| JD Signal | MVP Covers? | Why not |
|---|---|---|
| Java / Spring Boot | ❌ No | Nice-to-have. One MVP won't make you senior in Java. Don't dilute. |
| C#/.NET / WCF / Oracle / Legacy modernization | ❌ No | Can't fake production legacy migration experience. |
| Kubernetes / Helm | ❌ No | Over-engineering for an MVP. Docker is enough. |
| Multi-tenant isolation | ❌ No | Adds 3-5 days of scope for a demo with one user. Not worth it. |


**This is fine.** The MVP isn't trying to check every box. It's closing the 3 gaps that matter most (data/SQL depth, analytical visualization, AI-enabled product) while reinforcing your existing strengths (Python backend, React, testing, CI/CD).


---


## 2. Technical Architecture


```
┌─────────────────────────────────────────────────┐
│                    FRONTEND                      │
│         React 18 + TypeScript + Vite             │
│                                                  │
│  ┌──────────┐ ┌──────────┐ ┌──────────────────┐ │
│  │ Filter   │ │ Charts   │ │ AI Ask Bar       │ │
│  │ Sidebar  │ │ (Recharts│ │ (NL → SQL →      │ │
│  │          │ │  /Tremor)│ │  Chart + Summary) │ │
│  └──────────┘ └──────────┘ └──────────────────┘ │
└──────────────────┬──────────────────────────────┘
                   │ REST (JSON)
┌──────────────────▼──────────────────────────────┐
│                  BACKEND                         │
│              FastAPI (Python)                    │
│                                                  │
│  /api/overview    → cached summary stats         │
│  /api/trends      → time-series aggregations     │
│  /api/top-items   → ranked lists with filters    │
│  /api/drill-down  → detail view for one entity   │
│  /api/ask         → NL → SQL → result + summary  │
│  /api/health      → healthcheck                  │
│                                                  │
│  ┌─────────┐  ┌──────────┐  ┌────────────────┐  │
│  │ Redis   │  │ BigQuery │  │ PostgreSQL     │  │
│  │ (cache) │  │ (heavy   │  │ (pre-agg       │  │
│  │         │  │  queries)│  │  + app state)  │  │
│  └─────────┘  └──────────┘  └────────────────┘  │
│                                                  │
│  ┌─────────────────────────────────────────────┐ │
│  │ AI Module (OpenAI / Claude API)             │ │
│  │ - Schema-constrained SQL generation         │ │
│  │ - Read-only enforcement (SELECT only)       │ │
│  │ - Row-limit injection (LIMIT 1000)          │ │
│  │ - Result → natural language summary         │ │
│  │ - Confidence flag (high/medium/low)         │ │
│  └─────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────┘
```


---


## 3. Dataset Choice


**Use TMDB (The Movie Database) — public API + available CSV dumps on Kaggle.**


Why this dataset specifically:
- The client works with *"clients across entertainment, technology, lifestyle, sports, and gaming"*
- Movies/TV data has rich analytical dimensions: genre, budget, revenue, ratings, cast, release dates, production companies, languages
- Enables impressive analytical queries: ROI by genre over time, seasonal release patterns, franchise performance, rating trends
- Readily available at 1M+ scale (movies + credits + ratings)
- Non-technical people (the client's strategy consultants) would intuitively understand the domain


**Data model (4 tables):**


```
titles (id, title, type, release_date, genre[], budget, revenue, rating, vote_count, runtime, language, production_company)
credits (id, title_id, person_name, role, department)
ratings_daily (title_id, date, avg_rating, vote_count)  -- time-series
genres (id, name)  -- lookup
```


Load into BigQuery (full dataset) + PostgreSQL (pre-aggregated materialized views for dashboard speed).


---


## 4. The 8 Analytical Queries That Prove SQL Depth


These are the queries that will live in your FastAPI endpoints and be visible in your repo. Each one demonstrates a specific SQL skill:


| # | Query | SQL Technique | Endpoint |
|---|---|---|---|
| 1 | Top 10 genres by median ROI per year | Window function + percentile | `/api/trends/genre-roi` |
| 2 | Month-over-month revenue growth by genre | `LAG()` window function | `/api/trends/revenue-growth` |
| 3 | Top 20 titles by rating with minimum vote threshold | CTE + `HAVING` + ranking | `/api/top-items/titles` |
| 4 | Genre market share over time (% of total releases per year) | `SUM() OVER (PARTITION BY)` | `/api/trends/market-share` |
| 5 | Franchise vs standalone title performance comparison | CTE + self-join + aggregation | `/api/overview/franchise-vs-standalone` |
| 6 | Seasonal release patterns (which months produce highest-grossing films) | Date extraction + conditional aggregation | `/api/trends/seasonal` |
| 7 | Director career trajectory (avg rating over their Nth film) | `ROW_NUMBER()` + aggregation | `/api/drill-down/director` |
| 8 | Budget-to-revenue efficiency cohorts (low/mid/high budget bands) | `NTILE()` + cohort grouping | `/api/overview/budget-cohorts` |


**These 8 queries alone demonstrate:** window functions, CTEs, `LAG`, `NTILE`, `ROW_NUMBER`, partitioned aggregations, conditional aggregation, self-joins, date functions, `HAVING`, percentile calculations.


That's more SQL depth than most candidates with "3+ years SQL" can show.


---


## 5. Frontend Spec (React + TypeScript)


### Layout


```
┌────────────────────────────────────────────────────┐
│  🎬 Media Insights Platform            [AI Ask ▾] │
├────────────┬───────────────────────────────────────┤
│            │                                       │
│  FILTERS   │   ROW 1: 3 KPI cards                 │
│            │   (total titles, avg ROI, top genre)  │
│  □ Year    │                                       │
│    range   │   ROW 2: 2 charts                    │
│            │   (genre ROI line | market share area)│
│  □ Genre   │                                       │
│    multi   │   ROW 3: 2 charts                    │
│            │   (seasonal heatmap | budget cohorts) │
│  □ Budget  │                                       │
│    range   │   ROW 4: Top titles table             │
│            │   (sortable, paginated)               │
│  [Apply]   │                                       │
│            │───────────────────────────────────────│
│            │   AI PANEL (expandable)               │
│            │   [Ask: "Which genre had best ROI     │
│            │    in 2024?"]                          │
│            │   → Generated SQL (shown, read-only)  │
│            │   → Chart result                      │
│            │   → Text summary                      │
│            │   → Confidence: 🟢 High               │
└────────────┴───────────────────────────────────────┘
```


### Component Tree (keep it flat)


```
App
├── FilterSidebar          (controlled state, lifts filters up)
├── KPIRow                 (3 stat cards)
├── ChartGrid
│   ├── GenreROIChart      (Recharts LineChart)
│   ├── MarketShareChart   (Recharts AreaChart)
│   ├── SeasonalHeatmap    (Recharts custom or simple grid)
│   └── BudgetCohortChart  (Recharts BarChart)
├── TitlesTable            (sortable, paginated, virtualized if >500 rows)
└── AskAIPanel
    ├── QueryInput
    ├── SQLDisplay         (syntax-highlighted, read-only)
    ├── ResultChart        (dynamic based on result shape)
    ├── SummaryText
    └── ConfidenceBadge
```


### Frontend Technical Decisions


| Decision | Choice | Why |
|---|---|---|
| Build tool | Vite | Fast, you know it, no SSR needed for a dashboard |
| Charts | Recharts | Lightweight, React-native, good for 6 chart types |
| State | TanStack Query | You already use it, perfect for cache + refetch on filter change |
| Cross-filtering | Lift filter state to App, pass down. TanStack Query keys include filters → auto-refetch | Simple, no over-engineering |
| Viewport-aware loading | IntersectionObserver on chart containers → fetch data only when visible | You already built this at Xonity — reuse the pattern |
| Large dataset rendering | For the table: `@tanstack/react-virtual`. For charts: aggregate server-side, never send 100k raw points to the browser | Proves "scalable" visualization |


---


## 6. AI "Ask" Feature — Spec with Guardrails


This is the feature that separates your MVP from a generic dashboard. It directly answers:


> *JD: "Ability to evaluate AI-generated output and identify potential quality, security, and data governance risks"*


### Flow


```
User types: "Which genres had the highest ROI in the last 5 years?"
                    │
                    ▼
        ┌─────────────────────┐
        │ 1. Schema Injection │  Inject table schemas + column types
        │    into system prompt│  as context (not raw data)
        └──────────┬──────────┘
                   ▼
        ┌─────────────────────┐
        │ 2. LLM generates   │  → SELECT genre, MEDIAN(revenue/budget)
        │    SQL query        │    FROM titles WHERE year >= 2021
        └──────────┬──────────┘    GROUP BY genre ORDER BY roi DESC
                   ▼
        ┌─────────────────────┐
        │ 3. VALIDATION LAYER │  ← THIS IS THE WHOLE POINT
        │                     │
        │  ✓ Parse SQL AST    │  (sqlglot library)
        │  ✓ SELECT only?     │  reject INSERT/UPDATE/DELETE/DROP
        │  ✓ Tables exist?    │  reject hallucinated table names
        │  ✓ Columns exist?   │  reject hallucinated column names
        │  ✓ Inject LIMIT 1000│  prevent full-table scan returns
        │  ✓ No subqueries    │  reduce complexity/cost
        │    deeper than 2    │
        └──────────┬──────────┘
                   ▼
           ┌───────┴───────┐
           │               │
        PASS            FAIL
           │               │
           ▼               ▼
   Execute against    Return error:
   BigQuery (read-    "I couldn't generate
   only service       a safe query for that.
   account)           Try rephrasing."
           │
           ▼
        ┌─────────────────────┐
        │ 4. Result → LLM    │  "Summarize this result set in
        │    Summary          │   2 sentences. Only state what
        │                     │   the data shows. Do not infer."
        └──────────┬──────────┘
                   ▼
        ┌─────────────────────┐
        │ 5. Confidence Score │
        │                     │
        │  🟢 High: <5 cols,  │
        │    simple agg,      │
        │    result non-empty  │
        │  🟡 Medium: complex │
        │    joins or >5 cols │
        │  🔴 Low: modified   │
        │    by validator or  │
        │    empty result     │
        └─────────────────────┘
```


### What to show the user


```
┌──────────────────────────────────────────────────┐
│ 🤖 AI Answer                   Confidence: 🟢│
│                                               │
│ SQL Executed:                                 │
│ ┌───────────────────────────────────────────┐ │
│ │ SELECT genre,                             │ │
│ │   ROUND(AVG(revenue/NULLIF(budget,0)),1)  │ │
│ │ FROM titles                               │ │
│ │ WHERE release_year >= 2021                │ │
│ │ GROUP BY genre ORDER BY 2 DESC LIMIT 10   │ │
│ └───────────────────────────────────────────┘ │
│                                               │
│ [Bar Chart: Horror 8.2x | Thriller 5.1x ...] │
│                                               │
│ Summary: Horror had the highest average ROI   │
│ at 8.2x over the past 5 years, followed by   │
│ Thriller at 5.1x. Big-budget Action films     │
│ ranked 6th despite highest gross revenue.     │
│                                               │
│ ⚠️ This SQL was auto-generated and validated. │
│ Always verify results against source data.    │
└──────────────────────────────────────────────────┘
```


---


## 7. Explicit Scope Boundaries


### ✅ IN SCOPE (build this)


| Item | Time |
|---|---|
| Data pipeline: download TMDB Kaggle dump → clean → load BigQuery + PostgreSQL | Day 1-2 |
| PostgreSQL materialized views for the 8 dashboard queries | Day 2-3 |
| FastAPI: 6-8 analytical endpoints + `/ask` AI endpoint | Day 3-6 |
| Redis caching on expensive endpoints (TTL 5 min) | Day 6 |
| React dashboard: filters, 4-6 charts, KPI cards, table | Day 7-11 |
| AI Ask panel: NL → validated SQL → BigQuery → chart + summary | Day 11-13 |
| pytest (12-15 tests: API responses, SQL validation, AI guardrails) | Day 13-14 |
| Vitest (5-8 tests: filter state, chart rendering, AI panel interaction) | Day 14 |
| Dockerfile + docker-compose | Day 14-15 |
| GitHub Actions: lint → test → build | Day 15 |
| README with architecture diagram, AI audit section | Day 15-16 |
| 2-min Loom walkthrough | Day 16 |


**Total: 16 working days (~3 weeks with buffer)**


### 🚫 OUT OF SCOPE (do NOT build this)


| Temptation | Why not |
|---|---|
| Authentication / login | No users. It's a demo. |
| Multi-tenancy | Adds 3-5 days, proves nothing for a demo |
| Deployment to cloud (GCP/AWS) | Docker + Loom video is enough. Don't burn days on infra. Run locally for the demo. |
| Kubernetes / Helm | Massive overkill |
| More than one dataset | Scope creep. One dataset, done well. |
| Real-time streaming data | The JD doesn't ask for it. Batch analytics is the use case. |
| User settings / preferences | Not a product. It's a proof-of-concept. |
| Mobile responsive | Nobody evaluates analytics dashboards on mobile |
| More than 6 charts | Gold-plating. 4-6 charts with cross-filtering beats 12 static charts. |
| SSR / Next.js | Vite SPA is fine. The backend is the star, not the meta-framework. |
| Custom chart library | Use Recharts. Don't build your own. |
| Fine-tuning an LLM | Use a commercial API with good prompting + validation. |


---


## 8. README Structure (This Is Part of the Deliverable)


The README is not an afterthought. It's the first thing a hiring manager reads.


```markdown
# 🎬 Media Insights Platform


Interactive analytics dashboard over ~26M entertainment industry records
with AI-powered natural language querying.


## Why I Built This
[2 sentences: built to demonstrate data-intensive full-stack engineering
with AI-enabled workflows for analytical products]


## Architecture
[The diagram from Section 2 above]


## Tech Stack
FastAPI · React 18 · TypeScript · BigQuery · PostgreSQL ·
Redis · Recharts · OpenAI API · Docker · GitHub Actions


## Analytical SQL Examples
[Show 3 of your best queries with comments explaining the technique]


## AI Query Feature — How It Works & How It's Guarded
[The validation flow from Section 6, emphasizing what gets REJECTED]


## 🤖 AI Tools in My Development Process
This section documents how I used AI tools while building this project.


### Tools Used
- Cursor (primary IDE with AI assist)
- Claude API (for the NL→SQL feature)


### What I Accepted from AI
- [Specific example]: Boilerplate for Recharts config — correct, saved 20 min
- [Specific example]: BigQuery client setup code — correct after minor edits


### What I Rejected from AI and Why
- [Specific example]: AI suggested storing raw SQL from user input
  directly — security risk, replaced with parameterized queries
- [Specific example]: AI-generated window function had wrong
  partition key — would have silently produced incorrect ROI numbers
- [Specific example]: AI suggested disabling type checking on a
  response parser — rejected, wrote proper Pydantic model instead


### My Review Protocol
1. Never merge AI-generated SQL without running EXPLAIN ANALYZE
2. All AI-generated backend code gets a pytest before commit
3. Type-check everything — AI often returns `any`


## How to Run
docker-compose up
# Frontend: localhost:5173
# API: localhost:8000/docs


## Tests
pytest (backend) | npm run test (frontend)
```


**The "What I Rejected" section is the single highest-signal thing in this entire MVP.** Almost no candidate does this. It directly answers the JD requirement: *"Ability to evaluate AI-generated output and identify potential quality, security, and data governance risks."*


---


## 9. Final Checklist: JD Requirement → MVP Evidence


| JD Requirement (exact text) | Covered? | Where in MVP |
|---|---|---|
| *"Build and support modern frontend applications using React, JavaScript, and TypeScript"* | ✅ | Entire dashboard |
| *"Develop and integrate backend services, RESTful APIs, and data-driven applications"* | ✅ | FastAPI, 8 endpoints |
| *"Work with relational databases and SQL to support product functionality and data-intensive systems"* | ✅ | 8 analytical queries, materialized views, BigQuery + PostgreSQL |
| *"Use AI tools as part of daily software development, including coding, testing, debugging, and optimization"* | ✅ | README AI audit section |
| *"Review and validate AI-generated code to ensure quality, security, performance, and maintainability"* | ✅ | README "What I Rejected" + AI SQL validation layer |
| *"Write and maintain automated unit, integration, and API tests"* | ✅ | pytest + Vitest |
| *"Participate in code reviews, documentation, CI/CD workflows, and production readiness activities"* | ✅ | GitHub Actions, Dockerfile, README |
| *"Contribute to scalable data visualization experiences"* | ✅ | Cross-filtered charts, viewport-aware loading, virtualized table |
| *"Ensure software is secure, observable, maintainable"* | ✅ | SQL injection prevention in AI feature, structured logging, type safety |
| Nice: *"Snowflake or BigQuery"* | ✅ | BigQuery as primary analytical store |
| Nice: *"Google Cloud Platform (GCP)"* | ✅ | BigQuery = GCP |
| Nice: *"Docker... GitHub Actions"* | ✅ | docker-compose + CI pipeline |
| Nice: *"data-intensive applications, analytics, visualization, and AI-enabled products"* | ✅ | The entire MVP |
| Nice: *"Java with Spring / Spring Boot"* | ❌ | Intentionally skipped |
| Nice: *"C#/.NET, ASP.NET, WCF, Oracle"* | ❌ | Intentionally skipped |
| Nice: *"Legacy application modernization"* | ❌ | Can't demo this |
| Nice: *"Kubernetes, Helm"* | ❌ | Out of scope |


**Coverage: 13/17 JD requirements addressed. The 4 misses are all unfakeable experience gaps (Java, .NET, legacy, K8s) that no MVP could credibly close.**


---


## 10. Definition of Done


The MVP is **done** when:


- [ ] `docker-compose up` brings up the full stack locally
- [ ] Dashboard loads with 4-6 interactive charts and a filter sidebar
- [ ] Clicking a filter re-fetches all visible charts via TanStack Query
- [ ] Viewport-aware loading: charts below the fold don't fetch until scrolled into view
- [ ] AI Ask panel: type a question → see generated SQL → see chart → see summary → see confidence badge
- [ ] AI Ask panel: type something malicious (e.g. `DROP TABLE`) → get a clean rejection
- [ ] `pytest` passes 12+ tests (API contract, SQL validation, AI guardrail enforcement)
- [ ] `npm run test` passes 5+ tests (filter state, chart render, AI panel)
- [ ] GitHub Actions CI runs green
- [ ] README contains architecture diagram, 3 SQL examples, and AI audit section with specific accept/reject examples
- [ ] 2-minute Loom video: show dashboard → apply filters → use AI Ask → show one rejected query → show test output


**If you finish all of this and have time left, STOP. Do not add features. Spend the remaining time on the cold email and resume rewrite.**
