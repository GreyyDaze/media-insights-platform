# AI Architecture: the grounded NL→SQL pipeline

The "Ask AI" feature turns a plain-English question into a chart. The guiding
rule is simple and non-negotiable:

> **The LLM never answers the question. The database does.**
> The model is a *translator* (English → SQL) and a *presenter* (summarize real
> rows) — never the oracle. A hallucinated number in a \$50M greenlight decision
> is a business-ending event, so everything around the probabilistic model is
> deterministic.

```
question
  │
  ▼
[1] Semantic layer      business terms → technical definitions
  │                     ("best ROI" = revenue/NULLIF(budget,0), "low-budget" = budget<10M)
  ▼
[2] Retrieval (RAG)     top-k schema + glossary + example Q&A→SQL pairs
  │                     from a metadata-only index (never the data rows)
  ▼
[3] LLM (structured)    strict JSON: { sql, assumptions[], chart_type }
  │                     non-conforming output is rejected, never executed
  ▼
[4] Guardrails          sqlglot AST: SELECT-only, allow-listed tables/columns,
  │                     LIMIT injected, depth cap, read-only txn
  ▼
[5] Database            the source of truth executes and returns real rows
  │
  ▼
[6] Grounded summary    the model sees ONLY the result set
  ▼
[7] Deterministic confidence   computed from the query's shape + result
```

## Layers and where they live

| Stage | Module | Responsibility |
| --- | --- | --- |
| 1. Semantic | `services/nl2sql/semantic.py` | Deterministic glossary (≈20 terms) mapped onto SQL definitions; produces user-visible **assumptions** |
| 2. Retrieval | `documents.py`, `embedding.py`, `retrieval.py` | Build a metadata corpus (schema, glossary, examples), embed it, retrieve top-k |
| 3. Generation | `client.py`, `generation.py` | Call the model, parse **strict JSON** into `GeneratedQuery`; reject on mismatch |
| 4. Guardrails | `validator.py` | sqlglot AST policy — the trust boundary |
| 5. Execution | `db.py` | Read-only, time-bounded transaction |
| 6. Summary | `client.py` | "describe only what you see" prompt |
| 7. Confidence | `confidence.py` | Rule-based score, not the model's self-report |
| Orchestration | `pipeline.py` | Wires the stages; `routers/ask.py` exposes them |

## 1. Semantic layer

Vague business words are resolved *before* the model sees them, so it never has
to guess. Each matched term contributes a technical definition to the prompt and
an **assumption** to the response (e.g. *Interpreted "low-budget" as: budget > 0
AND budget < 10,000,000*).

## 2. Retrieval-augmented generation (over metadata)

Only **metadata** is embedded — table/column schemas, the glossary, and ~20
example question→SQL pairs. The 26M data rows are never embedded.

- Backend: `PgVectorRetriever` + `FastEmbedEmbedder` (the only supported path;
  `NL2SQL_RETRIEVAL_BACKEND=pgvector`, `NL2SQL_EMBEDDING_BACKEND=fastembed`).
  Documents are indexed into `nl2sql_documents` at first query with
  `insights_api.services.nl2sql.retrieval.index_documents(engine, embedder)`.
- If retrieval fails at request time (model missing, DB hiccup) the pipeline
  logs a warning and continues with the semantic context only.

The corpus derives from the same registry the validator uses (for the Postgres
schema), so the prompt and the allow-list cannot drift apart there. One caveat:
questions routed to the BigQuery schema can still mention Postgres-only `mv_*`
views in the glossary, so keep glossary entries schema-aware when editing them.

## 3. Structured output

The model must return exactly:

```json
{ "sql": "SELECT ...", "assumptions": ["..."], "chart_type": "bar" }
```

`parse_generated_query()` rejects anything else (invalid JSON, missing `sql`,
wrong types) with a `GenerationError`, and the pipeline returns a clean rejection
instead of running a malformed query. `model_confidence` is accepted but ignored.

## 4. Guardrails (last line of defense)

`validate_sql()` parses SQL with sqlglot and enforces:

- exactly one statement, and it must be a `SELECT`;
- no DML/DDL nodes anywhere (`INSERT`, `DROP`, `COPY`, …);
- every table and column is on the allow-list;
- table-valued functions (`pg_read_file`, `generate_series`, …) are rejected and
  function calls must be on an allow-list (`pg_sleep` is not);
- a `LIMIT` is injected/capped, and `LIMIT ALL` / non-literal limits are replaced;
- subquery nesting is bounded.

It is *defense in depth*: the executor additionally runs every query in a
`READ ONLY` transaction with a statement timeout, and `/api/ask` is rate
limited per client IP (Redis fixed window) because it calls an LLM and can scan
the BigQuery warehouse. Responses are cached per question where configured.

## 7. Deterministic confidence

Computed by `score_confidence()` from the query's real shape and result:

| Level | Rule |
| --- | --- |
| 🟢 high | simple, single-table query, all columns resolved, rows returned |
| 🟡 medium | a join, a wide projection (>5 columns), one assumption, or the validator modified the query |
| 🔴 low | empty result, or two or more assumptions |

The badge therefore reflects the *query*, not the model's tone.

## Testing

The whole pipeline is exercised offline: the LLM client is faked, the retriever
is in-memory, and the executor returns canned rows. See
`tests/test_semantic.py`, `test_retrieval.py`, `test_generation.py`,
`test_confidence.py`, `test_nl2sql_pipeline.py`, and `test_nl2sql_validator.py`.
