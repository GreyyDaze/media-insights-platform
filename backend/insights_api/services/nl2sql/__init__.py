"""Natural-language -> SQL assistant (generation, validation, execution)."""

from .client import HeuristicClient, OpenAIChatClient, SqlGenerator, Summarizer, build_client
from .pipeline import AskResult, answer_question
from .schema import ALLOWED_TABLES, schema_context
from .validator import ValidationResult, validate_sql

__all__ = [
    "HeuristicClient",
    "OpenAIChatClient",
    "SqlGenerator",
    "Summarizer",
    "build_client",
    "AskResult",
    "answer_question",
    "ALLOWED_TABLES",
    "schema_context",
    "ValidationResult",
    "validate_sql",
]
