"""Parse and compare pgvector extension versions."""
from __future__ import annotations

import re

from app.core.pgvector_constants import MIN_PGVECTOR_VERSION

_VERSION = re.compile(r"^(\d+)\.(\d+)(?:\.(\d+))?")


def parse_pgvector_version(version: str) -> tuple[int, int, int] | None:
    """``"0.8.1"`` -> ``(0, 8, 1)``; ``None`` if it doesn't look like a version."""
    match = _VERSION.match(version.strip())
    if match is None:
        return None
    major, minor, patch = match.groups(default="0")
    return int(major), int(minor), int(patch)


def supports_iterative_scans(version: str) -> bool:
    parsed = parse_pgvector_version(version)
    return parsed is not None and parsed >= MIN_PGVECTOR_VERSION
