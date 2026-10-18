"""Natural-language question endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import Engine

from ..bigquery import BigQueryExecutor
from ..config import ApiSettings
from ..deps import (
    get_bigquery,
    get_engine,
    get_generator,
    get_retriever,
    get_settings,
    get_summarizer,
)
from ..schemas import AskRequest, AskResponse
from ..services.nl2sql import (
    BIGQUERY_SCHEMA,
    Retriever,
    SqlGenerator,
    Summarizer,
    answer_question,
    choose_schema,
)

router = APIRouter(tags=["ask"])


@router.post("/ask", response_model=AskResponse)
def ask(
    payload: AskRequest,
    engine: Engine = Depends(get_engine),
    settings: ApiSettings = Depends(get_settings),
    generator: SqlGenerator = Depends(get_generator),
    summarizer: Summarizer = Depends(get_summarizer),
    retriever: Retriever = Depends(get_retriever),
    bigquery: BigQueryExecutor | None = Depends(get_bigquery),
) -> AskResponse:
    schema = choose_schema(payload.question, bigquery_enabled=bigquery is not None)
    executor = None
    if schema is BIGQUERY_SCHEMA and bigquery is not None:
        executor = lambda sql: bigquery.execute(sql, settings.sql_max_rows)  # noqa: E731

    result = answer_question(
        payload.question,
        settings=settings,
        engine=engine,
        generator=generator,
        summarizer=summarizer,
        retriever=retriever,
        executor=executor,
        schema=schema,
    )
    return AskResponse(
        question=result.question,
        sql=result.sql,
        columns=result.columns,
        rows=result.rows,
        row_count=result.row_count,
        summary=result.summary,
        confidence=result.confidence,
        assumptions=result.assumptions,
        warnings=result.warnings,
        rejected=result.rejected,
        reason=result.reason,
        source=result.source,
    )
