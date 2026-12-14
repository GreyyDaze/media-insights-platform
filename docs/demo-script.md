# 2-minute demo script (Loom walkthrough)

Goal: a recruiting reviewer understands the product and the AI-engineering
judgment in two minutes, in the exact order they will click.

Pre-flight (before recording):
- `docker compose up -d postgres redis` and `make api` (or the deployed URLs).
- `cd frontend && npm run dev`; open http://localhost:5173 in a clean window.
- Have the deployed API + dashboard URLs open in a second tab.
- Have a terminal at the repo root.

## 0:00–0:15 — Frame it
"This is a Media Insights Platform: an interactive analytics dashboard over
~26 million entertainment records with natural-language querying. The interesting
part isn't the charts — it's that the AI **never** states a number. The database
does."

## 0:15–0:45 — The product (dashboard)
- Point at the KPI cards and the filter sidebar.
- Change a genre filter: "Every chart refetches because filter state is part of
  the query key."
- Scroll: "Charts below the fold fetch only when scrolled into view — a
  viewport-aware loader, so we don't fire every query on load."

## 0:45–1:20 — The AI feature, happy path
- In the Ask panel type: `which genres have the best roi for low-budget films`.
- Walk the output in order: **SQL → chart → summary → assumptions → confidence**.
  - "The model only wrote the SQL. It resolved 'low-budget' and 'best ROI'
    through a deterministic semantic layer — you can see those definitions in the
    assumptions."
  - "This SQL passed a sqlglot AST guard — SELECT-only, allow-listed tables,
    injected LIMIT — and ran in a read-only transaction. The rows are real."
  - "The confidence badge is computed from the query, not by the model grading
    itself."

## 1:20–1:45 — The rejection path (the money shot)
- Type: `DROP TABLE titles` and submit.
- "Clean rejection. Nothing executed, nothing reached the database. Same for a
  hallucinated table name or non-JSON model output — the contract fails before
  validation."

## 1:45–2:00 — Engineering proof + close
- Terminal: `make test` → "125 backend tests," then `cd frontend && npm test` →
  "40 frontend tests."
- Show the repo: "8 materialized views with the technique documented per file, a
  green CI pipeline that builds the production image and smoke-tests `/api/health`,
  and a README whose AI-audit section lists what I rejected from the model and
  why. Happy to walk through any layer."
