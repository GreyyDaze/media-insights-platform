"""Natural-language -> SQL assistant (generation, validation, execution)."""

from .client import HeuristicClient, OpenAIChatClient, SqlGenerator, Summarizer, build_client
from .confidence import HIGH, LOW, MEDIUM, score_confidence
from .generation import GeneratedQuery, GenerationError, parse_generated_query
from .pipeline import AskResult, answer_question
from .retrieval import (
    InMemoryRetriever,
    NullRetriever,
    PgVectorRetriever,
    Retriever,
    build_retriever,
    index_documents,
)
from .schema import ALLOWED_TABLES, schema_context
from .semantic import GLOSSARY, normalize_question
from .validator import ValidationResult, validate_sql

__all__ = [
    "HeuristicClient",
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
    "NullRetriever",
    "PgVectorRetriever",
    "Retriever",
    "build_retriever",
    "index_documents",
    "ALLOWED_TABLES",
    "schema_context",
    "GLOSSARY",
    "normalize_question",
    "ValidationResult",
    "validate_sql",
]
