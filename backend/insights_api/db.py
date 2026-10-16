"""Database engine + a read-only query executor with hard limits.

Defense in depth: even though the NL->SQL validator only allows SELECTs, the
executor runs every generated query inside a ``READ ONLY`` transaction with a
statement timeout, so a bug in validation still cannot mutate data.
"""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Engine, create_engine, text

from .config import ApiSettings


def build_engine(settings: ApiSettings) -> Engine:
    return create_engine(
        settings.database_url,
        future=True,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=10,
    )


def ping(engine: Engine) -> bool:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:  # pragma: no cover - connectivity dependent
        return False


def _jsonable(value: object) -> object:
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return value


def execute_readonly(
    engine: Engine,
    sql: str,
    max_rows: int,
    statement_timeout_ms: int,
) -> tuple[list[str], list[list[object]]]:
    """Execute a validated SELECT in a read-only, time-bounded transaction."""
    with engine.connect() as conn:
        trans = conn.begin()
        try:
            conn.exec_driver_sql("SET TRANSACTION READ ONLY")
            conn.exec_driver_sql(f"SET LOCAL statement_timeout = {int(statement_timeout_ms)}")
            result = conn.exec_driver_sql(sql)
            columns = list(result.keys())
            rows = [
                [_jsonable(value) for value in row] for row in result.fetchmany(max_rows)
            ]
        finally:
            trans.rollback()
    return columns, rows
