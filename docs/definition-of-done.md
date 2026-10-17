# Definition of Done — verification

Checklist from PRD §10, with the evidence and the command that verifies each
item. Run from the repository root unless noted.

| # | Definition of Done | Status | Evidence / verification |
|---|---|---|---|
| 1 | `docker-compose up` brings up the full stack locally | ✅ | `docker-compose.yml` (Postgres + Redis + API). Verify: `docker compose up -d` then `curl localhost:8000/api/health`. |
| 2 | Dashboard loads with 4–6 interactive charts and a filter sidebar | ✅ | `frontend/src/` — 4 Recharts panels + KPI cards + virtualized titles table + `FilterBar`. Verify: `make frontend-test`. |
| 3 | Clicking a filter re-fetches the visible charts via TanStack Query | ✅ | Filter state lives in `App.tsx` and is part of every query key. Verify: frontend tests + manual. |
| 4 | Viewport-aware loading (below-the-fold charts fetch on scroll) | ✅ | `IntersectionObserver` loader in the panel components. Verify: frontend tests. |
| 5 | AI Ask panel: question → SQL → chart → summary → confidence badge | ✅ | `frontend/src/components/ask/AskAIPanel.tsx`. Verify: `POST /api/ask`. |
| 6 | AI Ask panel: malicious input → clean rejection | ✅ | Guardrail in `backend/insights_api/services/nl2sql/validator.py`. Verify: `pytest tests/test_validator.py` (`DROP TABLE` rejected). |
| 7 | `pytest` passes 12+ tests | ✅ | **125 passed** with `IT_DATABASE_URL`; **99 passed / 26 skipped** offline. Verify: `make test`. |
| 8 | `npm run test` passes 5+ tests | ✅ | **40** Vitest tests across 13 files. Verify: `cd frontend && npm test`. |
| 9 | GitHub Actions CI runs green | ✅ | `.github/workflows/ci.yml` (lint → test → build) plus path-filtered `api.yml` (image build + `/api/health` smoke), `web.yml` (Vercel), `etl.yml` (monthly sync). |
| 10 | README has architecture diagram, 3 SQL examples, AI audit section | ✅ | [`README.md`](../README.md) — Architecture, Analytical SQL Examples, “AI Tools in My Development Process”. |

## Notes

- Item 1 runs the API in-container; the local workflow also supports
  `make db-up` + `make api` for a fast edit loop.
- Item 9’s `web.yml`/`etl.yml` deploy jobs are guarded by repository variables and
  skip cleanly when those secrets are absent, so the pipeline stays green on a
  fresh clone.
- The remaining PRD §10 item that cannot be automated here is the **2-minute Loom
  walkthrough** — a recording script is provided in
  [`demo-script.md`](./demo-script.md).
