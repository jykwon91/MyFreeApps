"""Operator scripts look sources up through source_repo, never with their own queries.

source_repo is the only place that filters soft-deleted sources
(``deleted_at``), so a script that selects from the ``source`` table itself,
as raw SQL or through the ORM, matches deleted rows. This keeps that pattern
from coming back. It covers ``scripts/`` and the one-off scripts that sit in
the backend root (``seed_youtube_lineups.py``).
"""
from __future__ import annotations

import re
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
SCRIPT_FILES = sorted(
    [*(BACKEND_DIR / "scripts").glob("*.py"), *BACKEND_DIR.glob("*.py")]
)
NOT_SCRIPTS = {"conftest.py"}
SOURCE_TABLE_ACCESS = re.compile(
    r"\b(?:FROM|JOIN|UPDATE|INTO)\s+source\b|\bselect\(\s*Source\b",
    re.IGNORECASE,
)


def test_script_files_are_found() -> None:
    names = {path.name for path in SCRIPT_FILES}
    assert "seed_youtube_lineups.py" in names
    assert "ingest_agent.py" in names


def test_scripts_do_not_query_the_source_table_themselves() -> None:
    offenders = sorted(
        f"{path.name}:{number}"
        for path in SCRIPT_FILES
        if path.name not in NOT_SCRIPTS
        for number, line in enumerate(path.read_text().splitlines(), start=1)
        if SOURCE_TABLE_ACCESS.search(line)
    )
    assert offenders == [], (
        "use source_repo (it filters deleted_at), not a query on source: " + ", ".join(offenders)
    )
