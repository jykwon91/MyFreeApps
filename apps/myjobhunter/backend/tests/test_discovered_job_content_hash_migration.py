"""The ``postfp261222`` migration fingerprints stored postings and retires duplicate copies."""
from __future__ import annotations

import importlib.util
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import Connection, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from app.core.posting_fingerprint import posting_fingerprint
from app.models.application.application import Application
from app.models.company.company import Company
from app.models.discovery.discovered_job import DiscoveredJob
from tests import audited_write_seeds as seeds
from tests.discovery_twin_cases import realistic_inbox

_MIGRATION = (
    Path(__file__).parent.parent / "alembic" / "versions" / "postfp261222_backfill_discovered_job_content_hash.py"
)
NOW = datetime.now(timezone.utc)
NELNET = posting_fingerprint("Nelnet", "Remote Senior Software Engineer", "Lincoln, NE", "remote")


def _load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("postfp261222", _MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _upgrade(conn: Connection) -> None:
    with Operations.context(MigrationContext.configure(conn)):
        _load_migration().upgrade()


def _downgrade(conn: Connection) -> None:
    with Operations.context(MigrationContext.configure(conn)):
        _load_migration().downgrade()


async def _run(db_engine: AsyncEngine, step: Any = _upgrade) -> None:
    async with db_engine.begin() as conn:
        await conn.run_sync(step)


def _copy(user_id: uuid.UUID, external_id: str, **fields: Any) -> DiscoveredJob:
    """One stored copy of the measured posting (as fetched before fingerprints were written)."""
    values: dict[str, Any] = {
        "source": "jsearch", "title": "Remote Senior Software Engineer", "company_name": "Nelnet",
        "location": "Lincoln, NE", "remote_type": "remote", "discovered_at": NOW - timedelta(days=1), **fields,
    }
    return DiscoveredJob(user_id=user_id, source_external_id=external_id, **values)


async def _seed(db: AsyncSession, *copies: DiscoveredJob) -> None:
    db.add_all(copies)
    await db.commit()


async def _state(db: AsyncSession, user_id: uuid.UUID) -> dict[str, tuple[bool, bool]]:
    """external id → (has the posting's fingerprint, expired)."""
    rows = (await db.execute(
        select(DiscoveredJob).where(DiscoveredJob.user_id == user_id).execution_options(populate_existing=True),
    )).scalars()
    return {row.source_external_id: (row.content_hash == NELNET, row.expired_at is not None) for row in rows}


@pytest.fixture()
async def owner(db: AsyncSession) -> uuid.UUID:
    user = await seeds.user(db)
    await db.commit()
    return user.id


async def test_the_realistic_inbox_keeps_one_row_per_posting(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    postings, distinct = realistic_inbox()
    await _seed(db, *(DiscoveredJob(user_id=owner, **posting) for posting in postings))

    await _run(db_engine)

    rows = list((await db.execute(select(DiscoveredJob).where(DiscoveredJob.user_id == owner))).scalars())
    live = [row for row in rows if row.expired_at is None]
    assert (len(rows), len(live), len(rows) - len(live)) == (146, distinct, 146 - distinct) == (146, 120, 26)
    assert len({row.content_hash for row in live}) == distinct and None not in {row.content_hash for row in live}
    assert {row.content_hash for row in rows if row.expired_at is not None} == {None}


async def test_the_user_s_copy_is_kept_over_a_scored_or_newer_one(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    await _seed(
        db,
        _copy(owner, "scored", score=80, scored_at=NOW),
        _copy(owner, "newest", discovered_at=NOW),
        _copy(owner, "saved", saved_at=NOW, discovered_at=NOW - timedelta(days=9)),
    )

    await _run(db_engine)

    assert await _state(db, owner) == {"saved": (True, False), "scored": (False, True), "newest": (False, True)}


async def test_an_applied_copy_is_kept_even_once_expired(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    company = Company(user_id=owner, name="Nelnet")
    db.add(company)
    await db.flush()
    application = Application(user_id=owner, company_id=company.id, role_title="Senior Software Engineer")
    db.add(application)
    await db.flush()
    await _seed(
        db,
        _copy(owner, "applied", promoted_application_id=application.id, promoted_at=NOW, expired_at=NOW),
        _copy(owner, "saved", saved_at=NOW),
        _copy(owner, "inbox"),
    )

    await _run(db_engine)

    assert await _state(db, owner) == {"applied": (True, True), "saved": (False, False), "inbox": (False, True)}


async def test_a_listed_copy_is_kept_over_an_expired_scored_one(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    await _seed(
        db,
        _copy(owner, "expired-scored", score=90, scored_at=NOW, expired_at=NOW - timedelta(days=1)),
        _copy(owner, "closed", source_expires_at=NOW - timedelta(days=1)),
        _copy(owner, "listed", discovered_at=NOW - timedelta(days=5)),
    )

    await _run(db_engine)

    assert await _state(db, owner) == {
        "listed": (True, False), "expired-scored": (False, True), "closed": (False, True),
    }


async def test_the_company_board_copy_is_kept_over_an_aggregator_one(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    await _seed(db, _copy(owner, "aggregator", score=70, scored_at=NOW), _copy(owner, "board", source="greenhouse"))

    await _run(db_engine)

    assert await _state(db, owner) == {"board": (True, False), "aggregator": (False, True)}


async def test_a_dismissed_posting_takes_its_inbox_copies_with_it(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    await _seed(
        db,
        _copy(owner, "dismissed", dismissed_at=NOW, dismissed_reason="not_interested"),
        _copy(owner, "dismissed-again", dismissed_at=NOW),
        _copy(owner, "inbox-1"),
        _copy(owner, "inbox-2", score=60, scored_at=NOW),
    )

    await _run(db_engine)

    assert await _state(db, owner) == {
        "dismissed": (True, False), "dismissed-again": (True, False),
        "inbox-1": (False, True), "inbox-2": (False, True),
    }


async def test_a_saved_copy_of_a_dismissed_posting_is_kept(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    await _seed(db, _copy(owner, "dismissed", dismissed_at=NOW), _copy(owner, "saved", saved_at=NOW), _copy(owner, "x"))

    await _run(db_engine)

    assert await _state(db, owner) == {"dismissed": (True, False), "saved": (True, False), "x": (False, True)}


async def test_two_saved_copies_both_stay_saved_and_listed(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    await _seed(db, _copy(owner, "older", saved_at=NOW, discovered_at=NOW - timedelta(days=3)),
                _copy(owner, "newer", saved_at=NOW))

    await _run(db_engine)

    assert await _state(db, owner) == {"newer": (True, False), "older": (False, False)}


async def test_other_users_and_other_postings_are_separate(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    other = (await seeds.user(db)).id
    await _seed(
        db, _copy(owner, "mine"), _copy(other, "theirs"),
        _copy(owner, "omaha", location="Omaha, NE", remote_type="onsite", title="Senior Software Engineer"),
        _copy(owner, "lincoln", location="Lincoln, NE", remote_type="onsite", title="Senior Software Engineer"),
        _copy(owner, "blank", company_name="Unknown company"),
    )

    await _run(db_engine)

    rows = (await db.execute(select(DiscoveredJob))).scalars().all()
    assert {row.source_external_id: row.expired_at for row in rows} == dict.fromkeys(
        ("mine", "theirs", "omaha", "lincoln", "blank"),
    )
    assert {row.source_external_id for row in rows if row.content_hash is None} == {"blank"}


async def test_a_second_run_writes_nothing(db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID) -> None:
    await _seed(db, _copy(owner, "a", saved_at=NOW), _copy(owner, "b"), _copy(owner, "c", dismissed_at=NOW))
    await _run(db_engine)
    first = {row.id: (row.content_hash, row.expired_at, row.updated_at) for row in (
        await db.execute(select(DiscoveredJob).execution_options(populate_existing=True))).scalars()}

    await _run(db_engine)

    second = {row.id: (row.content_hash, row.expired_at, row.updated_at) for row in (
        await db.execute(select(DiscoveredJob).execution_options(populate_existing=True))).scalars()}
    assert second == first


async def test_a_stale_hash_moves_without_tripping_the_unique_index(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    """A row that holds the fingerprint but isn't kept gives it up before the keeper takes it."""
    await _seed(db, _copy(owner, "holder", content_hash=NELNET), _copy(owner, "saved", saved_at=NOW))

    await _run(db_engine)

    assert await _state(db, owner) == {"saved": (True, False), "holder": (False, True)}


async def test_downgrade_clears_the_fingerprints(db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID) -> None:
    await _seed(db, _copy(owner, "a"), _copy(owner, "b"))
    await _run(db_engine)

    await _run(db_engine, _downgrade)

    rows = (await db.execute(select(DiscoveredJob).execution_options(populate_existing=True))).scalars().all()
    assert {row.content_hash for row in rows} == {None}
