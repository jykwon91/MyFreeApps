"""The ``postfp261222`` migration fingerprints stored postings and retires duplicate copies."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from types import ModuleType
from typing import Any

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import Connection, select, text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from app.core.posting_fingerprint import posting_fingerprint
from app.models.application.application import Application
from app.models.company.company import Company
from app.models.discovery.discovered_job import DiscoveredJob
from tests import audited_write_seeds as seeds
from tests.discovery_twin_cases import (
    boilerplate_snippet,
    edited_copy,
    job_text,
    nelnet_text,
    realistic_inbox,
    template_heavy_text,
)
from tests.migration_module import load_revision

NOW = datetime.now(timezone.utc)
NELNET = posting_fingerprint("Nelnet", "Remote Senior Software Engineer", "Lincoln, NE", "remote")


def _load_migration() -> ModuleType:
    return load_revision("postfp261222_backfill_discovered_job_content_hash")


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
        "location": "Lincoln, NE", "remote_type": "remote", "discovered_at": NOW - timedelta(days=1),
        "description": nelnet_text(external_id), **fields,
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
    assert (len(rows), len(live), len(rows) - len(live)) == (146, distinct, 146 - distinct) == (146, 116, 30)
    assert len({row.content_hash for row in live}) == distinct and None not in {row.content_hash for row in live}
    assert {row.content_hash for row in rows if row.expired_at is not None} == {None}
    assert None not in {row.fingerprint for row in rows}
    # An agency's two clients, two teams' remote roles, two products in one office: two postings each.
    for company in ("Jobot", "Cerner Corporation", "Garmin"):
        assert len({row.content_hash for row in live if row.company_name == company}) == 2, company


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
    await db.commit()  # The migration's ALTER waits on any open reader.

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
    try:
        hashes = (await db.execute(text("SELECT content_hash FROM discovered_jobs"))).scalars().all()
        columns = (await db.execute(text(
            "SELECT column_name FROM information_schema.columns WHERE table_name = 'discovered_jobs'",
        ))).scalars().all()
        assert set(hashes) == {None}
        assert "fingerprint" not in columns
        # The undo path for the expired copies, as the migration documents it: one expired_at for the run.
        expired = (await db.execute(text(
            "SELECT expired_at FROM discovered_jobs WHERE expired_at IS NOT NULL",
        ))).scalars().all()
        assert len(expired) == 1
    finally:
        await db.rollback()
        await _run(db_engine)


async def test_copies_of_different_requisitions_stay_apart(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    """Same company, title and location bucket, different text: an agency's two clients
    (shared agency boilerplate), or two teams' remote roles at one employer."""
    await _seed(
        db,
        _copy(owner, "jobot-fintech-1", company_name="Jobot", description=job_text("fintech", "jobot")),
        _copy(owner, "jobot-fintech-2", company_name="Jobot", discovered_at=NOW - timedelta(days=3),
              description="Via Indeed. " + job_text("fintech", "jobot")),
        _copy(owner, "jobot-health", company_name="Jobot", description=job_text("health", "jobot")),
        _copy(owner, "payments-team", description=job_text("payments", "nelnet")),
        _copy(owner, "servicing-team", description=job_text("servicing", "nelnet")),
    )

    await _run(db_engine)

    rows = {row.source_external_id: row for row in (await db.execute(
        select(DiscoveredJob).where(DiscoveredJob.user_id == owner).execution_options(populate_existing=True),
    )).scalars()}
    assert {name for name, row in rows.items() if row.expired_at is not None} == {"jobot-fintech-2"}
    live = [row for row in rows.values() if row.expired_at is None]
    assert len({row.content_hash for row in live}) == 4 and None not in {row.content_hash for row in live}


async def test_a_copy_with_no_description_is_never_expired(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    await _seed(db, _copy(owner, "a"), _copy(owner, "blank", description=None), _copy(owner, "short", description="Apply now."))

    await _run(db_engine)

    rows = (await db.execute(
        select(DiscoveredJob).where(DiscoveredJob.user_id == owner).execution_options(populate_existing=True),
    )).scalars().all()
    assert {row.source_external_id: row.expired_at for row in rows} == dict.fromkeys(("a", "blank", "short"))
    assert len({row.content_hash for row in rows}) == 3


async def test_a_dismissal_older_than_the_window_does_not_hide_a_new_requisition(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    long_ago = NOW - timedelta(days=120)
    await _seed(
        db,
        _copy(owner, "dismissed", dismissed_at=long_ago, updated_at=long_ago, discovered_at=long_ago),
        _copy(owner, "relisted"),
        _copy(owner, "relisted-copy", discovered_at=NOW - timedelta(days=2)),
    )

    await _run(db_engine)

    # The stale dismissal is a posting of its own, as the app hashes a listing it no longer holds back.
    assert await _state(db, owner) == {
        "dismissed": (False, False), "relisted": (True, False), "relisted-copy": (False, True),
    }
    hashes = {row.source_external_id: row.content_hash for row in (await db.execute(
        select(DiscoveredJob).where(DiscoveredJob.user_id == owner),
    )).scalars()}
    assert hashes["dismissed"] is not None and hashes["dismissed"] != hashes["relisted"]


async def test_plan_is_a_dry_run_of_the_upgrade(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    """What the PR's pre-deploy check runs: ``plan`` over a read-only SELECT, nothing written."""
    await _seed(db, _copy(owner, "a", saved_at=NOW), _copy(owner, "b"), _copy(owner, "c", description=None))
    async with db_engine.connect() as conn:
        rows = (await conn.execute(text("SELECT * FROM discovered_jobs"))).mappings().all()
        now = (await conn.execute(text("SELECT now()"))).scalar_one()

    target = _load_migration().plan(rows, now)

    by_name = {row["source_external_id"]: target[row["id"]] for row in rows}
    assert {name: expire for name, (_, _, expire) in by_name.items()} == {"a": False, "b": True, "c": False}
    assert by_name["a"][1] == NELNET and by_name["b"][1] is None and by_name["c"][1] not in (None, NELNET)
    assert {row["content_hash"] for row in rows} == {None}


async def test_the_backfill_leaves_updated_at_alone(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    """The 90-day window reads updated_at as "last listed": a backfill write must not renew it."""
    long_ago = NOW - timedelta(days=120)
    await _seed(db, _copy(owner, "dismissed", dismissed_at=long_ago, updated_at=long_ago), _copy(owner, "b"))

    await _run(db_engine)

    rows = {row.source_external_id: row for row in (await db.execute(
        select(DiscoveredJob).where(DiscoveredJob.user_id == owner).execution_options(populate_existing=True),
    )).scalars()}
    assert rows["dismissed"].updated_at == long_ago and rows["dismissed"].fingerprint is not None


async def test_copies_join_the_posting_their_text_matches_not_a_chain(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    """A matches B and B matches C, but A and C don't: grouped as the app compares a fetched
    listing (against the kept row), C stays a posting of its own instead of a retired copy
    the next fetch would bring back."""
    a_text = job_text("chain-a", words=120)
    c_text = job_text("chain-c", words=120)
    await _seed(
        db,
        _copy(owner, "a", saved_at=NOW, description=a_text),
        _copy(owner, "b", description=f"{a_text} {c_text}"),
        _copy(owner, "c", description=c_text),
    )

    await _run(db_engine)

    assert {name: expired for name, (_, expired) in (await _state(db, owner)).items()} == {
        "a": False, "b": True, "c": False,
    }


async def test_a_saved_boilerplate_snippet_does_not_absorb_full_openings(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    """The snippet ranks first (saved and scored), so it would be the keeper: two openings
    sharing the employer's 70% template must still stay two postings, neither expired."""
    await _seed(
        db,
        _copy(owner, "snippet", company_name="Acme", description=boilerplate_snippet(), saved_at=NOW, score=90),
        _copy(owner, "payments", company_name="Acme", description=template_heavy_text("payments")),
        _copy(owner, "search", company_name="Acme", description=template_heavy_text("search")),
        _copy(owner, "search-copy", company_name="Acme", discovered_at=NOW - timedelta(days=4),
              description=edited_copy(template_heavy_text("search"))),
    )

    await _run(db_engine)

    rows = {row.source_external_id: row for row in (await db.execute(
        select(DiscoveredJob).where(DiscoveredJob.user_id == owner).execution_options(populate_existing=True),
    )).scalars()}
    assert {name for name, row in rows.items() if row.expired_at is not None} == {"search-copy"}
    assert len({rows[name].content_hash for name in ("snippet", "payments", "search")}) == 3


def _segment(seed: str) -> str:
    return job_text(seed, words=60).split(". ")[0]


async def test_a_copy_never_joins_through_a_row_the_backfill_expires(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    """Dismissed D (text C+X), scored H (C+X+Y), inbox R (C+Y). H is a copy of D and is
    expired with it; R matches only H, so (as a fetch would) it stays a posting of its own."""
    c, x, y = _segment("c"), _segment("x"), _segment("y")
    await _seed(
        db,
        _copy(owner, "dismissed", dismissed_at=NOW - timedelta(days=1), description=f"{c} {x}"),
        _copy(owner, "scored", score=80, scored_at=NOW, description=f"{c} {x} {y}"),
        _copy(owner, "inbox", description=f"{c} {y}"),
    )

    await _run(db_engine)

    assert {name: expired for name, (_, expired) in (await _state(db, owner)).items()} == {
        "dismissed": False, "scored": True, "inbox": False,
    }
