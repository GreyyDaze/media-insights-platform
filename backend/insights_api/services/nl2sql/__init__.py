"""Natural-language -> SQL assistant (generation, validation, execution)."""

from .client import OpenAIChatClient, SqlGenerator, Summarizer, build_client
from .confidence import HIGH, LOW, MEDIUM, score_confidence
from .generation import GeneratedQuery, GenerationError, parse_generated_query
from .pipeline import AskResult, answer_question
from .retrieval import (
    InMemoryRetriever,
    PgVectorRetriever,
    Retriever,
    build_retriever,
    index_documents,
)
from .router import choose_schema
from .schema import ALLOWED_TABLES, BIGQUERY_SCHEMA, POSTGRES_SCHEMA, Schema, schema_context
from .semantic import GLOSSARY, normalize_question
from .validator import ValidationResult, validate_sql

__all__ = [
    "OpenAIChatClient",
    "SqlGenerator",
    "Summarizer",
    "build_client",
    "HIGH",
    "LOW",
    "MEDIUM",
    "score_confidence",
    "GeneratedQuery",
    "GenerationError",
    "parse_generated_query",
    "AskResult",
    "answer_question",
    "InMemoryRetriever",
    "PgVectorRetriever",
    "Retriever",
    "build_retriever",
    "index_documents",
    "ALLOWED_TABLES",
    "BIGQUERY_SCHEMA",
    "POSTGRES_SCHEMA",
    "Schema",
    "choose_schema",
    "schema_context",
    "GLOSSARY",
    "normalize_question",
    "ValidationResult",
    "validate_sql",
]
