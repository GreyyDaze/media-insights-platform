# Production hardening: remove offline fallbacks

## Goal

The runtime currently degrades silently: no Redis -> in-memory cache, no LLM
key -> heuristic SQL generator, no data source -> synthetic rows. That is fine
for a demo but hides misconfiguration in production. This change makes every
production path fail fast and explicit, and moves all test doubles into the
test suite (they are never selectable at runtime).

## Principles

- Required infrastructure (Redis, an LLM key, a data source) raises on startup
  / build with a clear message instead of substituting a fake.
- Fakes (in-memory cache, heuristic generator, null retriever) live only in
  `tests/`.
- Tests inject their doubles through the app factory (`create_app(runtime=...)`)
  rather than relying on runtime fallbacks.

## Phases

1. **Backend wiring**
   - `cache.py`: remove `MemoryCache`; `build_cache` raises if Redis is
     unreachable.
   - `services/nl2sql/client.py`: remove `HeuristicClient`; `build_client`
     raises if `OPENAI_API_KEY` is unset.
   - `services/nl2sql/retrieval.py`: remove `NullRetriever` and the `enabled`
     flag; RAG off is expressed by passing `retriever=None`.
   - `main.py`: introduce a `Runtime` value object + `build_runtime()` and let
     `create_app(runtime=...)` accept an injected runtime for tests.
   - `config.py`: drop `cache_enabled`.
2. **Pipeline**
   - `extract/factory.py`: `auto` resolves to local CSVs or Kaggle, else raises.
   - `cli.py`: only cap synthetic titles when the source is explicitly
     synthetic.
   - `load/bigquery.py`: requesting the BigQuery target without config raises.
3. **Tests**
   - New `tests/fakes.py` with `MemoryCache`, `HeuristicClient`, `NullRetriever`.
   - `test_api.py` builds an injected `Runtime`; `test_retrieval.py` /
     `test_extract.py` updated for the new contracts.
4. **Tooling / docs**
   - `make db-up` starts Redis alongside Postgres.
   - README / docs stop advertising implicit offline mode; fakes are test-only.
