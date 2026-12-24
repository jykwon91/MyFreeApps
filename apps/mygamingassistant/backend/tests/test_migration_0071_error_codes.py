"""0071 widens ``source_sync_job``'s error-code CHECK (from 0070) with ``classifier_unavailable``.

The parametrized test saves a failed job with every code against the migrated
schema (CI builds the test database with ``alembic upgrade head``); the others
read the migration scripts, in the style of the 0062/0063 CHECK tests.
"""
from __future__ import annotations

import importlib.util
import re
from datetime import datetime, timezone
from pathlib import Path
from types import ModuleType
from unittest.mock import MagicMock, patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.source_sync_job_constants import ERROR_CODE_CLASSIFIER_UNAVAILABLE, SOURCE_SYNC_ERROR_CODES
from app.models.game.source import Source
from app.models.game.source_sync_job import SourceSyncJob

_VERSIONS = Path(__file__).resolve().parents[1] / "alembic" / "versions"


def _load(filename: str) -> ModuleType:
    spec = importlib.util.spec_from_file_location(filename.removesuffix(".py"), _VERSIONS / filename)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _codes_0070_allowed() -> list[str]:
    source = (_VERSIONS / "0070_source_sync_job.py").read_text(encoding="utf-8")
    check = re.search(r'"error_code IN \((.*?)\)",\s*name="ck_sourcesyncjob_error_code"', source, re.S)
    assert check is not None
    return re.findall(r"'([a-z_]+)'", check.group(1))


@pytest.mark.asyncio
@pytest.mark.parametrize("code", SOURCE_SYNC_ERROR_CODES)
async def test_a_failed_job_saves_with_every_error_code(db: AsyncSession, code: str) -> None:
    source = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PL0071"})
    db.add(source)
    await db.flush()
    db.add(SourceSyncJob(
        source_id=source.id, status="failed", error_code=code, error="x", finished_at=datetime.now(timezone.utc),
    ))
    await db.flush()


def test_0071_keeps_0070s_codes_and_adds_only_classifier_unavailable() -> None:
    migration = _load("0071_ingestion_ledger.py")
    assert list(migration._ERROR_CODES) == _codes_0070_allowed()
    assert set(migration._ERROR_CODES) | {ERROR_CODE_CLASSIFIER_UNAVAILABLE} == set(SOURCE_SYNC_ERROR_CODES)


def _ops(direction: str) -> list[tuple[str, str]]:
    """Run 0071's upgrade or downgrade against a recording ``op``: (call, its SQL or CHECK text)."""
    migration = _load("0071_ingestion_ledger.py")
    op = MagicMock()
    with patch.object(migration, "op", op):
        getattr(migration, direction)()
    calls = []
    for name, args, _ in op.mock_calls:
        if name == "execute":
            calls.append((name, str(args[0])))
        elif name in ("create_check_constraint", "drop_constraint") and args[0] == "ck_sourcesyncjob_error_code":
            calls.append((name, args[2] if name == "create_check_constraint" else ""))
    return calls


def test_0071_upgrade_allows_classifier_unavailable() -> None:
    checks = [text for name, text in _ops("upgrade") if name == "create_check_constraint"]
    assert len(checks) == 1
    assert set(re.findall(r"'([a-z_]+)'", checks[0])) == set(SOURCE_SYNC_ERROR_CODES)


def test_0071_downgrade_recodes_the_new_code_before_restoring_0070s_check() -> None:
    calls = _ops("downgrade")
    names = [name for name, _ in calls]
    recode = names.index("execute")
    assert "classifier_unavailable" in calls[recode][1] and "'unexpected'" in calls[recode][1]
    restore = names.index("create_check_constraint")
    assert recode < names.index("drop_constraint") < restore
    assert re.findall(r"'([a-z_]+)'", calls[restore][1]) == _codes_0070_allowed()
