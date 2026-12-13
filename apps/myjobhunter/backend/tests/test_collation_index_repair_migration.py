"""The ``collrepair261213`` migration removes duplicate postings and rebuilds indexes.

A damaged unique index is stood in for by an invalid one: a concurrent unique
build over duplicate rows fails and leaves the index behind, unenforced, which
only a rebuild over deduplicated rows can make good.
"""
from __future__ import annotations

import datetime as dt
import importlib.util
import uuid
from collections.abc import AsyncIterator, Callable
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest
import pytest_asyncio
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from app.models.application.application import Application
from app.models.company.company import Company
from app.models.discovery.discovered_job import DiscoveredJob

_MIGRATION = (
    Path(__file__).parent.parent / "alembic" / "versions" / "collrepair261213_repair_collation_indexes.py"
)
_INDEX = "uq_discovered_user_source_extid"
_OLDER = dt.datetime(2026, 4, 1, tzinfo=dt.timezone.utc)
_NEWER = dt.datetime(2026, 6, 1, tzinfo=dt.timezone.utc)


def _load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("collrepair261213", _MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest_asyncio.fixture
async def unenforced_dedup_index(db: AsyncSession, db_engine: AsyncEngine) -> AsyncIterator[None]:
    """Drop the dedup index for the test, and put the real one back afterwards."""
    index = next(i for i in DiscoveredJob.__table__.indexes if i.name == _INDEX)
    async with db_engine.begin() as conn:
        await conn.execute(text(f"DROP INDEX {_INDEX}"))
    try:
        yield
    finally:
        await db.rollback()
        async with db_engine.begin() as conn:
            await conn.execute(DiscoveredJob.__table__.delete())
            await conn.execute(text(f"DROP INDEX IF EXISTS {_INDEX}"))
            await conn.run_sync(index.create)


async def _leave_unique_index_over_duplicates(db_engine: AsyncEngine) -> None:
    async with db_engine.connect() as conn:
        autocommit = await conn.execution_options(isolation_level="AUTOCOMMIT")
        with pytest.raises(IntegrityError):
            await autocommit.execute(text(
                f"CREATE UNIQUE INDEX CONCURRENTLY {_INDEX} "
                "ON discovered_jobs (user_id, source, source_external_id)"
            ))


async def _index_is_valid(db_engine: AsyncEngine) -> bool:
    async with db_engine.connect() as conn:
        return await conn.scalar(
            text("SELECT indisvalid FROM pg_index WHERE indexrelid = to_regclass(:name)"),
            {"name": _INDEX},
        )


def _posting(user_id: uuid.UUID, external_id: str, **values: Any) -> DiscoveredJob:
    values.setdefault("source", "jsearch")
    values.setdefault("updated_at", _OLDER)
    return DiscoveredJob(
        id=uuid.uuid4(),
        user_id=user_id,
        source_external_id=external_id,
        title="Engineer",
        company_name="Acme",
        **values,
    )


async def _ids(db: AsyncSession) -> set[uuid.UUID]:
    return set((await db.execute(select(DiscoveredJob.id))).scalars())


async def _repair(db_engine: AsyncEngine) -> None:
    migration = _load_migration()
    async with db_engine.begin() as conn:
        await conn.run_sync(migration.repair)


@pytest.mark.asyncio
async def test_keeps_the_scored_then_newest_copy_and_restores_uniqueness(
    db: AsyncSession, db_engine: AsyncEngine, user_factory: Callable[..., Any],
    unenforced_dedup_index: None,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    other_user_id = uuid.UUID((await user_factory())["id"])

    scored = _posting(user_id, "scored-wins", score=80, updated_at=_OLDER)
    unscored_but_newer = _posting(user_id, "scored-wins", updated_at=_NEWER)
    older = _posting(user_id, "newest-wins", updated_at=_OLDER)
    newer = _posting(user_id, "newest-wins", updated_at=_NEWER)
    oldest = _posting(user_id, "newest-wins", updated_at=_OLDER - dt.timedelta(days=1))
    # Each shares only part of a key, so none of them is a copy.
    other_source = _posting(user_id, "newest-wins", source="greenhouse")
    other_user = _posting(other_user_id, "newest-wins")
    other_external_id = _posting(user_id, "something-else")
    db.add_all([
        scored, unscored_but_newer, older, newer, oldest,
        other_source, other_user, other_external_id,
    ])
    await db.commit()
    await _leave_unique_index_over_duplicates(db_engine)

    await _repair(db_engine)

    assert await _ids(db) == {
        scored.id, newer.id, other_source.id, other_user.id, other_external_id.id,
    }
    assert await _index_is_valid(db_engine)
    db.add(_posting(user_id, "newest-wins"))
    with pytest.raises(IntegrityError, match=_INDEX):
        await db.flush()


@pytest.mark.asyncio
@pytest.mark.parametrize("state", ["saved", "dismissed", "promoted"])
async def test_aborts_without_changes_when_an_extra_copy_was_triaged(
    state: str, db: AsyncSession, db_engine: AsyncEngine, user_factory: Callable[..., Any],
    unenforced_dedup_index: None,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    if state == "promoted":
        company = Company(user_id=user_id, name="Acme")
        db.add(company)
        await db.flush()
        application = Application(user_id=user_id, company_id=company.id, role_title="Engineer")
        db.add(application)
        await db.flush()
        values = {"promoted_application_id": application.id, "promoted_at": _OLDER}
    else:
        values = {f"{state}_at": _OLDER}

    postings = [
        _posting(user_id, "triaged", score=80),
        _posting(user_id, "triaged", **values),
        # A second key with nothing triaged must survive the abort too.
        _posting(user_id, "untouched"),
        _posting(user_id, "untouched"),
    ]
    db.add_all(postings)
    await db.commit()
    await _leave_unique_index_over_duplicates(db_engine)

    with pytest.raises(RuntimeError, match=str(postings[1].id)):
        await _repair(db_engine)

    assert await _ids(db) == {posting.id for posting in postings}
    assert not await _index_is_valid(db_engine)


@pytest.mark.asyncio
async def test_a_triaged_copy_that_is_kept_does_not_abort(
    db: AsyncSession, db_engine: AsyncEngine, user_factory: Callable[..., Any],
    unenforced_dedup_index: None,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    saved_and_scored = _posting(user_id, "kept", score=80, saved_at=_OLDER)
    db.add_all([saved_and_scored, _posting(user_id, "kept")])
    await db.commit()
    await _leave_unique_index_over_duplicates(db_engine)

    await _repair(db_engine)

    assert await _ids(db) == {saved_and_scored.id}


@pytest.mark.asyncio
async def test_with_no_duplicates_only_rebuilds_the_collatable_indexes(
    db_engine: AsyncEngine,
) -> None:
    async def file_nodes() -> dict[str, int]:
        async with db_engine.connect() as conn:
            rows = await conn.execute(text(
                "SELECT relname, pg_relation_filenode(oid) AS node FROM pg_class "
                "WHERE relkind = 'i' AND relnamespace = current_schema()::regnamespace"
            ))
            return {row.relname: row.node for row in rows}

    before = await file_nodes()
    await _repair(db_engine)
    after = await file_nodes()

    rebuilt = {name for name in before if before[name] != after[name]}
    # A text key, a unique constraint's index, a lower() expression.
    assert {_INDEX, "alembic_version_pkc", "uq_skill_user_name"} <= rebuilt
    # uuid and timestamp keys sort the same under any C library.
    assert "ix_discovered_user_id" not in rebuilt
