"""Make ``python -m insights_etl.analytics`` work."""

from .analytics.cli import main

if __name__ == "__main__":
    raise SystemExit(main())
