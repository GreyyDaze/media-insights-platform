"""Locate the repo's SQL assets from any installation layout.

They live at ``<repo>/sql`` in a source checkout. A non-editable install (the
Docker image) puts the package in site-packages, where ``parents[3]`` no longer
points at the repo -- so search upward for a ``sql`` directory and allow an
explicit ``INSIGHTS_SQL_DIR`` override (the Dockerfile can set it).
"""

from __future__ import annotations

import os
from pathlib import Path


def sql_dir(kind: str) -> Path:
    """Return the directory holding the SQL for ``kind`` (``ddl`` or ``mv``)."""
    override = os.environ.get("INSIGHTS_SQL_DIR")
    if override:
        return Path(override) / kind
    for base in Path(__file__).resolve().parents:
        candidate = base / "sql"
        if (candidate / kind).is_dir():
            return candidate / kind
    # Fall back to the historical location so the error message is meaningful.
    return Path(__file__).resolve().parents[3] / "sql" / kind
