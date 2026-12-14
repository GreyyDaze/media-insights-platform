"""Command-line interface for the ETL pipeline.

Usage:
    python -m insights_etl run --source synthetic --target postgres
    python -m insights_etl run                 # uses .env / auto-detection
    python -m insights_etl mv                  # build analytical materialized views
    python -m insights_etl refresh             # refresh materialized views
    python -m insights_etl sync                # incremental TMDB API pull
    python -m insights_etl backfill --from-year 2017   # fill historical gaps
    python -m insights_etl explain             # EXPLAIN ANALYZE each view
"""

from __future__ import annotations

import argparse
import logging
from pathlib import Path

from sqlalchemy import create_engine

from .analytics import (
    VIEWS,
    create_materialized_views,
    refresh_materialized_views,
)
from .backfill import backfill
from .config import LoadTarget, Settings, SourceKind, get_settings
from .extract import build_extractor
from .extract.base import RawData
from .load import load_bigquery, load_postgres
from .logging_setup import configure_logging
from .sync import sync
from .transform import NormalizedData, normalize

log = logging.getLogger("insights_etl")


def _apply_limit(raw: RawData, limit: int | None) -> RawData:
    if limit is None:
        return raw
    raw.movies = raw.movies.head(limit)
    keep = set(raw.movies["id"].tolist()) if "id" in raw.movies.columns else set()
    if raw.credits is not None and "movie_id" in raw.credits.columns:
        raw.credits = raw.credits[raw.credits["movie_id"].isin(keep)]
    if raw.ratings_daily is not None and "title_id" in raw.ratings_daily.columns:
        raw.ratings_daily = raw.ratings_daily[raw.ratings_daily["title_id"].isin(keep)]
    return raw


def _save_parquet(data: NormalizedData, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, frame in data.tables.items():
        path = out_dir / f"{name}.parquet"
        frame.to_parquet(path, index=False)
    log.info("Wrote normalized parquet snapshots to %s", out_dir)


def _print_summary(data: NormalizedData, counts: dict[str, dict[str, int]]) -> None:
    report = data.report
    print("\n=== ETL summary =========================================")
    print(f"  source                : {report.source}")
    print(f"  raw movie rows        : {report.raw_movies:,}")
    print(f"  raw credit rows       : {report.raw_credits:,}")
    print(f"  dropped (missing id)  : {report.dropped_missing_id:,}")
    print(f"  dropped (bad genres)  : {report.dropped_bad_json:,}")
    print(f"  deduped titles        : {report.deduped_titles:,}")
    print("  --------------------------------------------------------")
    for table, frame in data.tables.items():
        n = len(frame)
        loaded = counts.get("postgres", {}).get(table)
        bigquery = counts.get("bigquery", {}).get(table)
        suffix = ""
        if loaded is not None:
            suffix += f"  pg={loaded:,}"
        if bigquery is not None:
            suffix += f"  bq={bigquery:,}"
        print(f"  {table:<14} rows       : {n:>10,}{suffix}")
    if report.notes:
        print("  notes                 : " + "; ".join(report.notes))
    print("=========================================================\n")


def cmd_run(args: argparse.Namespace) -> int:
    settings: Settings = get_settings()
    if args.source:
        settings = settings.model_copy(update={"etl_source": SourceKind(args.source)})

    # If the synthetic generator will be used, cap it so --limit saves work.
    will_generate = settings.etl_source is SourceKind.SYNTHETIC
    if args.limit and will_generate:
        settings = settings.model_copy(
            update={"synthetic_titles": min(settings.synthetic_titles, args.limit)}
        )

    configure_logging(settings.log_level, settings.log_format)

    raw = build_extractor(settings).extract()
    raw = _apply_limit(raw, args.limit)

    data = normalize(raw)

    if args.save_parquet:
        _save_parquet(data, settings.data_processed_dir)

    target = LoadTarget(args.target)
    if target is LoadTarget.BOTH and not settings.has_bigquery_config:
        # Documented behavior: with no GCP config, only Postgres is loaded.
        # (Previously the run crashed after the Postgres load.)
        log.warning("GCP_PROJECT is not set - skipping the BigQuery load (Postgres only).")
        target = LoadTarget.POSTGRES
    counts: dict[str, dict[str, int]] = {}
    if target in (LoadTarget.POSTGRES, LoadTarget.BOTH):
        ddl_path = Path(args.ddl) if args.ddl else None
        counts["postgres"] = load_postgres(data, settings, ddl_path)
    if target in (LoadTarget.BIGQUERY, LoadTarget.BOTH):
        counts["bigquery"] = load_bigquery(data, settings)

    if target in (LoadTarget.POSTGRES, LoadTarget.BOTH) and args.refresh_views:
        _build_views(settings)

    _print_summary(data, counts)
    return 0


def _build_views(settings: Settings) -> None:
    log.info("Building %d materialized views", len(VIEWS))
    engine = create_engine(settings.database_url, future=True)
    create_materialized_views(engine)


def cmd_sync(args: argparse.Namespace) -> int:
    settings: Settings = get_settings()
    configure_logging(settings.log_level, settings.log_format)
    report = sync(
        settings,
        lookback_days=args.lookback_days,
        movie_ids=args.movie_id or None,
    )
    print("\n=== incremental sync ====================================")
    print(f"  window                : {report.start} .. {report.end}")
    print(f"  changed titles        : {report.changed:,}")
    for table in ("titles", "title_genres", "credits", "ratings_daily"):
        if table in report.counts:
            print(f"  {table:<21} : {report.counts[table]:>10,}")
    print("=========================================================\n")
    return 0


def cmd_backfill(args: argparse.Namespace) -> int:
    settings = get_settings()
    configure_logging(settings.log_level, settings.log_format)
    report = backfill(
        settings,
        start_year=args.from_year,
        end_year=args.to_year,
        min_vote_count=args.min_vote_count,
        batch_size=args.batch_size,
    )
    print("\n=== backfill =============================================")
    print(f"  years                 : {report.start_year} .. {report.end_year}")
    print(f"  discovered titles     : {report.discovered:,}")
    for table in ("genres", "titles", "title_genres", "credits"):
        if table in report.counts:
            print(f"  {table:<21} : {report.counts[table]:>10,}")
    print("=========================================================\n")
    return 0


def cmd_mv(args: argparse.Namespace) -> int:
    settings = get_settings()
    configure_logging(settings.log_level, settings.log_format)
    _build_views(settings)
    return 0


def cmd_refresh(args: argparse.Namespace) -> int:
    settings = get_settings()
    configure_logging(settings.log_level, settings.log_format)
    engine = create_engine(settings.database_url, future=True)
    refresh_materialized_views(engine, concurrently=args.concurrently)
    return 0


def cmd_explain(args: argparse.Namespace) -> int:
    settings = get_settings()
    configure_logging(settings.log_level, settings.log_format)
    engine = create_engine(settings.database_url, future=True)
    with engine.connect() as conn:
        for spec in VIEWS:
            plan = conn.exec_driver_sql(
                f"EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) "
                f"SELECT {', '.join(spec.columns)} FROM {spec.name}"
            ).fetchall()
            print(f"\n### {spec.name}  ({spec.technique})")
            for (line,) in plan:
                print("   " + line)
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="insights-etl", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    run = sub.add_parser("run", help="Extract -> transform -> load.")
    run.add_argument("--source", choices=[s.value for s in SourceKind], default=None)
    run.add_argument(
        "--target",
        choices=[t.value for t in LoadTarget],
        default=LoadTarget.BOTH.value,
    )
    run.add_argument("--limit", type=int, default=None, help="Only process the first N titles.")
    run.add_argument("--ddl", default=None, help="Path to a custom Postgres DDL file.")
    run.add_argument("--save-parquet", dest="save_parquet", action="store_true", default=True)
    run.add_argument("--no-save-parquet", dest="save_parquet", action="store_false")
    run.add_argument(
        "--refresh-views",
        dest="refresh_views",
        action="store_true",
        default=True,
        help="Build/refresh analytical materialized views after loading to Postgres.",
    )
    run.add_argument("--no-refresh-views", dest="refresh_views", action="store_false")
    run.set_defaults(func=cmd_run)

    mv = sub.add_parser("mv", help="Build (or rebuild) the analytical materialized views.")
    mv.set_defaults(func=cmd_mv)

    sync_parser = sub.add_parser(
        "sync", help="Incrementally pull titles changed since the last run (TMDB API)."
    )
    sync_parser.add_argument(
        "--lookback-days",
        dest="lookback_days",
        type=int,
        default=None,
        help="Re-scan this many days before the cursor for late edits.",
    )
    sync_parser.add_argument(
        "--movie-id",
        dest="movie_id",
        type=int,
        action="append",
        help="Sync these specific TMDB ids instead of the change feed (repeatable).",
    )
    sync_parser.set_defaults(func=cmd_sync)

    backfill_parser = sub.add_parser(
        "backfill", help="Fill historical gaps via TMDB /discover (release years)."
    )
    backfill_parser.add_argument(
        "--from-year",
        dest="from_year",
        type=int,
        required=True,
        help="First release year to pull.",
    )
    backfill_parser.add_argument(
        "--to-year",
        dest="to_year",
        type=int,
        default=None,
        help="Last release year to pull (default: current year).",
    )
    backfill_parser.add_argument(
        "--min-vote-count",
        dest="min_vote_count",
        type=int,
        default=50,
        help="Only pull titles with at least this many votes (default: 50).",
    )
    backfill_parser.add_argument(
        "--batch-size",
        dest="batch_size",
        type=int,
        default=200,
        help="Titles per upsert batch (default: 200).",
    )
    backfill_parser.set_defaults(func=cmd_backfill)

    refresh = sub.add_parser("refresh", help="Refresh the analytical materialized views.")
    refresh.add_argument(
        "--concurrently",
        action="store_true",
        help="Refresh without blocking readers.",
    )
    refresh.set_defaults(func=cmd_refresh)

    explain = sub.add_parser("explain", help="EXPLAIN ANALYZE each analytical view.")
    explain.set_defaults(func=cmd_explain)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
