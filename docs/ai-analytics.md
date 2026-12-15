# AI Analytics

> **In one paragraph.** The Ask feature turns a plain-English question into a
> chart or table. The guiding rule is simple: **the LLM never answers the
> question -- the database does.** The model translates English to SQL and
> summarizes the rows it receives; everything around it is deterministic
> (semantic layer, metadata retrieval, strict JSON, sqlglot guardrails,
> read-only execution, server-computed confidence). This document shows a real
> request, explains the workflow, and lists the safety controls.

## What it helps an analyst do

An analyst who does not write SQL can still explore the data: ask a question,
read the generated SQL to see exactly what ran, check the assumptions, and
trust the numbers because they came from the database.

### A real captured request

> **Question:** Which release month has the highest median ROI?

```sql
SELECT month, median_roi
FROM mv_seasonal
ORDER BY median_roi DESC NULLS LAST
LIMIT 1
```

| month | median_roi |
|---:|---:|
| 6 (June) | 2.362 |

**Confidence: Low** (several assumptions were needed), with the assumptions
shown to the user -- e.g. *"roi" = revenue divided by budget, free or unknown
budgets left out* and *"release month" = the month column of the seasonal
aggregation*. The summary is written from this row only: *"June shows the
highest typical return, about 2.36 times the budget."*

Why Low despite a correct query: a single-row answer built on an aggregation
with many assumptions is exactly what the deterministic confidence rules mark
down. A wrong interpretation would be visible in the SQL and assumptions
before anyone trusts the summary.

## The workflow

```
question
  │
  ▼
[1] Semantic layer      business terms → technical definitions
  │                     ("best ROI" = revenue/NULLIF(budget,0))
  ▼
[2] Retrieval (RAG)     top-k schema + glossary + example Q&A→SQL pairs
  │                     from a metadata-only index (never the data rows)
  ▼
[3] LLM (structured)    strict JSON: { sql, assumptions[], chart_type }
  │                     non-conforming output is rejected, never executed
  ▼
[4] Guardrails          sqlglot AST: SELECT-only, allow-listed
  │                     tables/columns/functions, LIMIT injected,
  │                     depth cap, read-only txn
  ▼
[5] Database            the source of truth executes and returns real rows
  │
  ▼
[6] Grounded summary    the model sees ONLY the result set
  ▼
[7] Deterministic confidence   computed from query shape + result size
```

## Safety controls

- **Exactly one statement**, and it must be a `SELECT`.
- **No DML/DDL** anywhere in the tree (`INSERT`, `DROP`, `COPY`, …).
- **Allow-listed tables and columns** from the schema registry.
- **Allow-listed functions**: table-valued functions (`pg_read_file`,
  `generate_series`, …) are rejected, and `pg_sleep`-style calls are not
  permitted.
- **Bounded output**: a `LIMIT` is injected or capped; `LIMIT ALL` and
  non-literal limits are replaced.
- **Bounded nesting**: subquery depth is capped.
- **Read-only execution** in a transaction with a statement timeout.
- **Rate limiting** per client IP on `/api/ask`.
- **Grounded summary**: the summarizer receives only the query result.

### What the guardrails do not protect against

They constrain what a query can *touch*, not what it *means*. A syntactically
safe query can still answer a slightly different question -- that is why the
SQL and assumptions are shown to the user, and why confidence drops when
assumptions accumulate.

## Confidence

Computed by `score_confidence()` from the query's real shape and result:

| Level | Rule |
|---|---|
| 🟢 high | simple, single-table query, all columns resolved, rows returned |
| 🟡 medium | a join, a wide projection (>5 columns), one assumption, or the validator modified the query |
| 🔴 low | empty result, or two or more assumptions |

The badge reflects the *query*, not the model's tone.

## Testing

The whole pipeline is exercised offline: the LLM client is faked, the retriever
is in-memory, and the executor returns canned rows. See
`tests/test_semantic.py`, `test_retrieval.py`, `test_generation.py`,
`test_confidence.py`, `test_nl2sql_pipeline.py` and `test_nl2sql_validator.py`.

---

## Technical reference

| Stage | Module | Responsibility |
|---|---|---|
| 1. Semantic | `services/nl2sql/semantic.py` | Deterministic glossary mapped onto SQL definitions; produces user-visible assumptions |
| 2. Retrieval | `documents.py`, `embedding.py`, `retrieval.py` | Metadata corpus (schema, glossary, examples), embedded and queried with pgvector + fastembed |
| 3. Generation | `client.py`, `generation.py` | Call the model, parse strict JSON into `GeneratedQuery`; reject on mismatch |
| 4. Guardrails | `validator.py` | sqlglot AST policy -- the trust boundary |
| 5. Execution | `db.py` | Read-only, time-bounded transaction |
| 6. Summary | `client.py` | "describe only what you see" prompt |
| 7. Confidence | `confidence.py` | Rule-based score, not the model's self-report |
| Orchestration | `pipeline.py` | Wires the stages; `routers/ask.py` exposes them |

Retrieval indexes **metadata only** -- table/column schemas, the glossary and
~20 example question→SQL pairs. The 26M data rows are never embedded.
`NL2SQL_RETRIEVAL_BACKEND=pgvector` and `NL2SQL_EMBEDDING_BACKEND=fastembed` are
the supported configuration; documents are indexed into `nl2sql_documents` on
first use. If retrieval fails at request time the pipeline logs a warning and
continues with the semantic context only.
