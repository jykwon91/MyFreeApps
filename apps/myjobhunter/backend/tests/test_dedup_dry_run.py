"""``scripts/ops/dedup_dry_run.py``: the pre-deploy dry run of the dedup backfill writes nothing."""
from __future__ import annotations

import importlib.util
import os
import uuid
from datetime import datetime, timezone
from types import ModuleType

import pytest
from sqlalchemy import text
from sqlalchemy.exc import InternalError

from tests.discovery_twin_cases import edited_copy, job_text, nelnet_text
from tests.migration_module import load_revision

_SCRIPT = os.path.join(os.path.dirname(__file__), "..", "scripts", "ops", "dedup_dry_run.py")
NOW = datetime(2026, 12, 22, tzinfo=timezone.utc)


def _script() -> ModuleType:
    spec = importlib.util.spec_from_file_location("dedup_dry_run", _SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_its_connection_is_read_only() -> None:
    engine = _script().read_only_engine(os.environ["DATABASE_URL"])
    try:
        with engine.connect() as conn:
            assert conn.execute(text("SHOW transaction_read_only")).scalar_one() == "on"
            with pytest.raises(InternalError, match="read-only transaction"):
                conn.execute(text("CREATE TEMPORARY TABLE dry_run_probe (id int)"))
    finally:
        engine.dispose()


def test_the_documented_command_skips_the_image_s_migrating_entrypoint() -> None:
    """The image's entrypoint runs ``alembic upgrade head`` before the command: a dry run
    started through it would apply the backfill it is meant to preview."""
    doc = _script().__doc__ or ""
    assert "--entrypoint python migrate scripts/ops/dedup_dry_run.py" in doc
    entrypoint = os.path.join(os.path.dirname(__file__), "..", "..", "docker", "entrypoint.sh")
    with open(entrypoint) as handle:
        assert "alembic upgrade head" in handle.read()


def _row(external_id: str, description: str | None, **fields: object) -> dict[str, object]:
    return {
        "id": uuid.uuid4(), "user_id": uuid.UUID(int=1), "source": "jsearch", "source_external_id": external_id,
        "title": "Senior Software Engineer", "company_name": "Nelnet", "location": "Lincoln, NE",
        "remote_type": "remote", "description": description, "content_hash": None, "dismissed_at": None,
        "saved_at": None, "saved_before_dismissed_at": None, "promoted_application_id": None,
        "promoted_at": None, "score": None, "expired_at": None, "source_expires_at": None,
        "discovered_at": NOW, "updated_at": NOW, **fields,
    }


def test_the_report_lists_each_row_flags_short_merges_and_sums_up() -> None:
    full = nelnet_text("LinkedIn")
    rows = [
        _row("a", full, saved_at=NOW),
        _row("b", nelnet_text("Indeed")),
        _row("d", job_text("another team", "nelnet")),
        _row("g", edited_copy(job_text("another team", "nelnet"))),
        # Two snippets: too short next to the full text, but they match each other on 55 pairs.
        _row("e", " ".join(full.split()[:56])),
        _row("f", " ".join(full.split()[:58])),
    ]

    lines = _script().report(rows, NOW, load_revision("postfp261222_backfill_discovered_job_content_hash"))

    assert len(lines) == 6 + 3 + 1
    assert len([line for line in lines if line.endswith("EXPIRE")]) == 3
    merges = sorted(line.split(":")[0] for line in lines if "MERGE" in line)
    assert merges == ["MERGE", "NEAR-THRESHOLD MERGE", "SHORT-TEXT MERGE"]
    [short] = [line for line in lines if line.startswith("SHORT-TEXT MERGE")]
    assert "55 vs 57 word pairs" in short
    assert any(line.startswith("MERGE: b into a ") for line in lines)
    assert lines[-1] == "rows=6 fingerprinted=6 postings=3 merged=3 would_expire=3 users=1"
