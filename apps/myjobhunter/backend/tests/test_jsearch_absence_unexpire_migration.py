"""The ``jsunexp261213`` migration restores JSearch postings expired by absence."""
from __future__ import annotations

import importlib.util
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import ModuleType

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import Connection, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from app.models.discovery.discovered_job import DiscoveredJob

_MIGRATION = (
    Path(__file__).parent.parent / "alembic" / "versions" / "jsunexp261213_unexpire_jsearch_absent_rows.py"
)


def _load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("jsunexp261213", _MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _upgrade(conn: Connection) -> None:
    with Operations.context(MigrationContext.configure(conn)):
        _load_migration().upgrade()


@pytest.mark.asyncio
async def test_upgrade_restores_only_recent_open_jsearch_rows(
    db: AsyncSession, db_engine: AsyncEngine, user_factory,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    now = datetime.now(timezone.utc)
    recent = now - timedelta(days=6)
    old = now - timedelta(days=8)
    cases: dict[str, tuple[str, datetime, datetime | None]] = {
        "no-close-date": ("jsearch", recent, None),
        "closes-later": ("jsearch", recent, now + timedelta(days=1)),
        "closed": ("jsearch", recent, now - timedelta(hours=1)),
        "discovered-too-long-ago": ("jsearch", old, None),
        "greenhouse": ("greenhouse", recent, None),
        "lever": ("lever", recent, None),
    }
    for external_id, (source, discovered_at, closes_at) in cases.items():
        db.add(DiscoveredJob(
            user_id=user_id, source=source, source_external_id=external_id,
            title="Engineer", company_name="Acme", discovered_at=discovered_at,
            source_expires_at=closes_at, expired_at=now,
        ))
    await db.commit()

    async with db_engine.begin() as conn:
        await conn.run_sync(_upgrade)

    rows = await db.execute(
        select(DiscoveredJob.source_external_id).where(
            DiscoveredJob.user_id == user_id, DiscoveredJob.expired_at.is_(None),
        ),
    )
    assert set(rows.scalars()) == {"no-close-date", "closes-later"}
