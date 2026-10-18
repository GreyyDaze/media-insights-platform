"""Read-only BigQuery executor for deep / full-grain analysis.

The NL->SQL assistant runs *validated* SELECTs. Postgres remains the serving
layer; BigQuery is queried only for questions that need the full-grain history
the serving layer does not hold.
"""

from __future__ import annotations

import logging
from datetime import date, datetime
from decimal import Decimal

from .config import ApiSettings

log = logging.getLogger(__name__)


def _jsonable(value: object) -> object:
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return value


class BigQueryExecutor:
    """Minimal read-only query executor over the BigQuery client."""

    name = "bigquery"

    def __init__(
        self,
        client: object,
        default_dataset: str | None = None,
        max_bytes_billed: int | None = None,
    ) -> None:
        self._client = client
        self._default_dataset = default_dataset
        self._max_bytes = max_bytes_billed

    def execute(self, sql: str, max_rows: int) -> tuple[list[str], list[list[object]]]:
        from google.cloud import bigquery

        job_config = bigquery.QueryJobConfig(default_dataset=self._default_dataset)
        if self._max_bytes is not None:
            job_config.maximum_bytes_billed = self._max_bytes
        result = self._client.query(sql, job_config=job_config).result()
        columns = [field.name for field in result.schema]
        rows = [
            [_jsonable(value) for value in row.values()]
            for _, row in zip(range(max_rows), result, strict=False)
        ]
        return columns, rows

    def ping(self) -> bool:
        try:
            self._client.query("SELECT 1").result()
            return True
        except Exception:  # pragma: no cover - connectivity dependent
            return False


def build_bigquery_executor(settings: ApiSettings) -> BigQueryExecutor:
    """Construct the BigQuery executor, raising if BigQuery is unconfigured."""
    if not settings.bigquery_enabled:
        raise RuntimeError("BigQuery is not configured (BIGQUERY_PROJECT is unset).")
    try:
        from google.cloud import bigquery
    except ImportError as exc:  # pragma: no cover - optional dependency
        raise RuntimeError(
            "BigQuery is configured but google-cloud-bigquery is not installed."
        ) from exc

    credentials = None
    if settings.bigquery_credentials_json:
        import json

        from google.oauth2 import service_account

        credentials = service_account.Credentials.from_service_account_info(
            json.loads(settings.bigquery_credentials_json)
        )
    elif settings.bigquery_credentials_file:
        from google.oauth2 import service_account

        credentials = service_account.Credentials.from_service_account_file(
            settings.bigquery_credentials_file
        )
    client = bigquery.Client(project=settings.bigquery_project, credentials=credentials)
    log.info("Deep analysis: BigQuery project=%s dataset=%s",
             settings.bigquery_project, settings.bigquery_dataset)
    return BigQueryExecutor(
        client,
        default_dataset=f"{settings.bigquery_project}.{settings.bigquery_dataset}",
        max_bytes_billed=settings.bigquery_max_bytes_billed,
    )
