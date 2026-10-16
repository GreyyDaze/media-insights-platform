"""CLI for the analytics layer (Phase 2).

Usage:
    python -m insights_etl.analytics.cli install   # apply all materialized views
    python -m insights_etl.analytics.cli drop
    python -m insights_etl.analytics.cli refresh [--concurrent]
    python -m insights_etl.analytics.cli query <view> [--limit N] [--genre X ...]
    python -m insights_etl.analytics.cli list
"""

from __future__ import annotations

import argparse

import pandas as pd

from ..analytics.migrations import (
    create_materialized_views,
    drop_materialized_views,
    refresh_materialized_views,
)
from ..analytics.queries import VIEWS, query_view
from .config import get_settings
from .logging_setup import configure_logging


def _engine(database_url: str):
    from sqlalchemy import create_engine

    return create_engine(database_url, future=True)


def cmd_list(args: argparse.Namespace) -> int:
    for view in VIEWS:
        print(f"{view.name:<28} {view.endpoint:<38} {view.technique}")
    return 0


def cmd_install(args: argparse.Namespace) -> int:
    settings = get_settings()
    configure_logging(settings.log_level, settings.log_format)
    engine = _engine(settings.database_url)
    create_materialized_views(engine)
    print(f"Installed {len(VIEWS)} materialized views.")
    return 0


def cmd_drop(args: argparse.Namespace) -> int:
    settings = get_settings()
    configure_logging(settings.log_level, settings.log_format)
    engine = _engine(settings.database_url)
    drop_materialized_views(engine)
    print("Dropped materialized views.")
    return 0


def cmd_refresh(args: argparse.Namespace) -> int:
    settings = get_settings()
    configure_logging(settings.log_level, settings.log_format)
    engine = _engine(settings.database_url)
    refresh_materialized_views(engine, concurrently=args.concurrent)
    print("Refreshed materialized views.")
    return 0


def cmd_query(args: argparse.Namespace) -> int:
    settings = get_settings()
    configure_logging(settings.log_level, settings.log_format)
    engine = _engine(settings.database_url)
    filters: dict[str, object] = {}
    if args.filter:
        for item in args.filter:
            key, value = item.split("=", 1)
            values = [v for v in value.split(",") if v]
            filters[key] = values if len(values) > 1 else values[0] if values else None
    df = query_view(engine, args.view, filters=filters, limit=args.limit, order_by=args.order_by)
    with pd.option_context("display.max_rows", 20, "display.width", 160, "display.max_columns", 12):
        print(df.to_string(index=False))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="insights-analytics", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("list", help="List registered views.").set_defaults(func=cmd_list)
    sub.add_parser("install", help="Apply materialized views.").set_defaults(func=cmd_install)
    sub.add_parser("drop", help="Drop materialized views.").set_defaults(func=cmd_drop)

    refresh = sub.add_parser("refresh", help="Refresh materialized views.")
    refresh.add_argument("--concurrent", action="store_true")
    refresh.set_defaults(func=cmd_refresh)

    query = sub.add_parser("query", help="Query a materialized view (read-only).")
    query.add_argument("view", help="View name.")
    query.add_argument("--limit", type=int, default=15)
    query.add_argument("--order-by", dest="order_by", default=None)
    query.add_argument("--filter", action="append", help="key=value or key=v1,v2")
    query.set_defaults(func=cmd_query)

    return parser


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    return args.func(args)
