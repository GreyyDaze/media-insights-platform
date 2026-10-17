"""The retrieval corpus: schema, glossary and few-shot examples as documents.

RAG here is *retrieval-augmented generation over metadata only* — the model is
handed the parts of the schema/glossary/examples that matter for the question,
not the millions of data rows. The corpus is small (a few dozen documents) and
built from the same single sources of truth the validator uses, so prompt and
guardrails can never disagree.
"""

from __future__ import annotations

from dataclasses import dataclass

from .examples import EXAMPLES
from .schema import ALLOWED_TABLES
from .semantic import GLOSSARY


@dataclass(frozen=True)
class RetrievedDoc:
    doc_id: str
    kind: str  # "schema" | "glossary" | "example"
    title: str
    text: str
    sql: str | None = None


def build_corpus() -> tuple[RetrievedDoc, ...]:
    """Build every retrievable document from the code-level sources of truth."""
    docs: list[RetrievedDoc] = []

    for name in sorted(ALLOWED_TABLES):
        columns = ", ".join(ALLOWED_TABLES[name])
        docs.append(
            RetrievedDoc(
                doc_id=f"schema:{name}",
                kind="schema",
                title=name,
                text=f"Table/view {name} with columns: {columns}.",
            )
        )

    for term in GLOSSARY:
        phrases = ", ".join(term.phrases)
        docs.append(
            RetrievedDoc(
                doc_id=f"glossary:{term.key}",
                kind="glossary",
                title=term.key,
                text=f"Business term ({phrases}): {term.definition}",
            )
        )

    for index, example in enumerate(EXAMPLES):
        docs.append(
            RetrievedDoc(
                doc_id=f"example:{index}",
                kind="example",
                title=example.question,
                text=f"Question: {example.question}\nSQL: {example.sql}",
                sql=example.sql,
            )
        )

    return tuple(docs)


def render_context(docs: list[RetrievedDoc]) -> str:
    """Format retrieved documents into a prompt block (examples keep their SQL)."""
    if not docs:
        return ""
    lines = ["Relevant schema, definitions and examples:"]
    for doc in docs:
        lines.append(f"- [{doc.kind}] {doc.text}")
    return "\n".join(lines)
