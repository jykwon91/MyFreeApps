"""Operator scripts look sources up through source_repo, never with raw SQL.

source_repo is the only place that filters soft-deleted sources
(``deleted_at``), so a script that selects from the ``source`` table itself
matches deleted rows. This keeps that pattern from coming back.
"""
from __future__ import annotations

import re
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent.parent / "scripts"
RAW_SOURCE_SQL = re.compile(r"\b(?:FROM|JOIN|UPDATE|INTO)\s+source\b", re.IGNORECASE)


def test_scripts_do_not_query_the_source_table_with_raw_sql() -> None:
    offenders = sorted(
        f"{path.name}:{number}"
        for path in SCRIPTS_DIR.glob("*.py")
        for number, line in enumerate(path.read_text().splitlines(), start=1)
        if RAW_SOURCE_SQL.search(line)
    )
    assert offenders == [], (
        "use source_repo (it filters deleted_at), not raw SQL on source: " + ", ".join(offenders)
    )
