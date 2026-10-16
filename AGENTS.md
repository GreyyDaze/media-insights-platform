# AGENTS.md

## Workflow

- **Always commit and deploy after completing a change.** Run the frontend
  checks (`npm run lint && npm run typecheck && npm test && npm run build` in
  `frontend/`), commit with a descriptive message, `git push`, and then deploy
  the frontend (`vercel --prod --yes` in `frontend/`). Do this without waiting
  for a separate "commit"/"deploy" instruction.
- Backend/API changes: deploy via FastAPI Cloud as described in `docs/`.
