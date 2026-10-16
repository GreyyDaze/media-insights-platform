"""Analytics layer: materialized views, migrations and a safe query runner."""

from .migrations import (
    create_materialized_views,
    drop_materialized_views,
    refresh_materialized_views,
)
from .queries import VIEWS, ViewSpec, get_view, query_view

__all__ = [
    "VIEWS",
    "ViewSpec",
    "get_view",
    "query_view",
    "create_materialized_views",
    "refresh_materialized_views",
    "drop_materialized_views",
]
