"""The scoring prefilter picks only rows the operator can see and has not triaged.

DB-backed. Production measured 89 of 146 scored postings already expired by
scoring time, because the top-N query ignored whether a listing was still
active. The filter must sit in the query (before the ``LIMIT``): applied
afterwards it would return fewer than N rows whenever stale rows rank first.
"""
from __future__ import annotations

import math
import random
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import insert, text
from sqlalchemy.dialects import postgresql
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.pgvector_constants import IVFFLAT_LISTS
from app.models.application.application import Application
from app.models.company.company import Company
from app.models.discovery.discovered_job import DiscoveredJob
from app.repositories.discovery import discovery_prefilter_repository as repo

_DIMS = 384


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _vec(first: float) -> list[float]:
    """A vector whose cosine distance to ``_vec(1.0)`` grows with ``first`` shrinking."""
    return [first, 1.0] + [0.0] * (_DIMS - 2)


_PROFILE = [1.0, 0.0] + [0.0] * (_DIMS - 2)


async def _job(
    db: AsyncSession,
    user_id: uuid.UUID,
    name: str,
    *,
    first: float = 1.0,
    **fields: object,
) -> DiscoveredJob:
    job = DiscoveredJob(
        user_id=user_id,
        source="jsearch",
        source_external_id=name,
        title=name,
        company_name="Acme",
        remote_type="remote",
        embedding=_vec(first),
        **fields,
    )
    db.add(job)
    await db.flush()
    return job


async def _promoted_application_id(db: AsyncSession, user_id: uuid.UUID) -> uuid.UUID:
    company = Company(user_id=user_id, name="Acme")
    db.add(company)
    await db.flush()
    application = Application(user_id=user_id, company_id=company.id, role_title="Engineer")
    db.add(application)
    await db.flush()
    return application.id


async def _ranked(db: AsyncSession, user_id: uuid.UUID, top_n: int) -> list[str]:
    rows = await repo.list_unscored_with_embedding_ranked(
        db, user_id, profile_embedding=_PROFILE, top_n=top_n,
    )
    return [r.title for r in rows]


async def _fifo(db: AsyncSession, user_id: uuid.UUID, top_n: int) -> list[str]:
    rows = await repo.list_unscored_fifo_fallback(db, user_id, top_n=top_n)
    return [r.title for r in rows]


async def _seed_excluded(db: AsyncSession, user_id: uuid.UUID) -> None:
    """One row per reason to leave a posting out, all the closest match."""
    past = _now() - timedelta(days=1)
    await _job(db, user_id, "expired", first=100.0, expired_at=past)
    await _job(db, user_id, "source-expired", first=100.0, source_expires_at=past)
    await _job(db, user_id, "dismissed", first=100.0, dismissed_at=past)
    await _job(db, user_id, "saved", first=100.0, saved_at=past)
    promoted = await _job(db, user_id, "promoted", first=100.0)
    promoted.promoted_application_id = await _promoted_application_id(db, user_id)
    promoted.promoted_at = past
    await _job(db, user_id, "scored", first=100.0, score=80)
    await db.flush()


@pytest.mark.asyncio
async def test_ranked_excludes_inactive_and_triaged_rows(db: AsyncSession, user_factory) -> None:
    uid = uuid.UUID((await user_factory())["id"])
    await _seed_excluded(db, uid)
    await _job(db, uid, "active", first=1.0)

    assert await _ranked(db, uid, 20) == ["active"]


@pytest.mark.asyncio
async def test_fifo_excludes_inactive_and_triaged_rows(db: AsyncSession, user_factory) -> None:
    uid = uuid.UUID((await user_factory())["id"])
    await _seed_excluded(db, uid)
    await _job(db, uid, "active")

    assert await _fifo(db, uid, 20) == ["active"]


@pytest.mark.asyncio
async def test_count_excludes_inactive_and_triaged_rows(db: AsyncSession, user_factory) -> None:
    uid = uuid.UUID((await user_factory())["id"])
    await _seed_excluded(db, uid)
    await _job(db, uid, "active")

    assert await repo.count_unscored_with_embedding(db, uid) == 1


@pytest.mark.asyncio
async def test_future_source_expiry_and_no_expiry_stay_eligible(
    db: AsyncSession, user_factory,
) -> None:
    uid = uuid.UUID((await user_factory())["id"])
    await _job(db, uid, "closes-later", first=3.0, source_expires_at=_now() + timedelta(days=3))
    await _job(db, uid, "no-expiry", first=2.0)

    assert await _ranked(db, uid, 20) == ["closes-later", "no-expiry"]


@pytest.mark.asyncio
async def test_ranking_order_is_preserved(db: AsyncSession, user_factory) -> None:
    uid = uuid.UUID((await user_factory())["id"])
    await _job(db, uid, "far", first=0.1)
    await _job(db, uid, "near", first=50.0)
    await _job(db, uid, "mid", first=2.0)

    assert await _ranked(db, uid, 20) == ["near", "mid", "far"]


@pytest.mark.asyncio
async def test_returns_full_top_n_when_stale_rows_would_outrank_active_ones(
    db: AsyncSession, user_factory,
) -> None:
    """The closest matches are all expired; a post-LIMIT filter would return none."""
    uid = uuid.UUID((await user_factory())["id"])
    past = _now() - timedelta(days=1)
    for i in range(5):
        await _job(db, uid, f"stale-{i}", first=100.0, expired_at=past)
    for i in range(4):
        await _job(db, uid, f"active-{i}", first=1.0 + i)

    assert await _ranked(db, uid, 3) == ["active-3", "active-2", "active-1"]


@pytest.mark.asyncio
async def test_other_users_rows_are_not_returned(db: AsyncSession, user_factory) -> None:
    uid = uuid.UUID((await user_factory())["id"])
    other = uuid.UUID((await user_factory())["id"])
    await _job(db, other, "theirs")

    assert await _ranked(db, uid, 20) == []


class TestIsStillScorable:
    @pytest.mark.asyncio
    async def test_active_unscored_row_is_scorable(self, db: AsyncSession, user_factory) -> None:
        uid = uuid.UUID((await user_factory())["id"])
        job = await _job(db, uid, "active")

        assert await repo.is_still_scorable(db, uid, job.id) is True

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "fields",
        [
            {"expired_at": _now() - timedelta(minutes=1)},
            {"source_expires_at": _now() - timedelta(minutes=1)},
            {"dismissed_at": _now()},
            {"saved_at": _now()},
            {"score": 70},
        ],
        ids=["expired", "source-expired", "dismissed", "saved", "scored"],
    )
    async def test_row_that_changed_state_is_not_scorable(
        self, db: AsyncSession, user_factory, fields: dict[str, object],
    ) -> None:
        uid = uuid.UUID((await user_factory())["id"])
        job = await _job(db, uid, "changed", **fields)

        assert await repo.is_still_scorable(db, uid, job.id) is False

    @pytest.mark.asyncio
    async def test_promoted_row_is_not_scorable(self, db: AsyncSession, user_factory) -> None:
        uid = uuid.UUID((await user_factory())["id"])
        job = await _job(db, uid, "promoted")
        job.promoted_application_id = await _promoted_application_id(db, uid)
        job.promoted_at = _now()
        await db.flush()

        assert await repo.is_still_scorable(db, uid, job.id) is False

    @pytest.mark.asyncio
    async def test_unknown_or_foreign_row_is_not_scorable(
        self, db: AsyncSession, user_factory,
    ) -> None:
        uid = uuid.UUID((await user_factory())["id"])
        other = uuid.UUID((await user_factory())["id"])
        theirs = await _job(db, other, "theirs")

        assert await repo.is_still_scorable(db, uid, theirs.id) is False
        assert await repo.is_still_scorable(db, uid, uuid.uuid4()) is False


# ---------------------------------------------------------------------------
# A real-sized table (5,000 rows) with the ivfflat index in place
# ---------------------------------------------------------------------------

_BULK_ROWS = 5_000


def _cosine_distance(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    return 1 - dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))


async def _seed_bulk(
    db: AsyncSession, user_id: uuid.UUID, *, active_every: int,
) -> dict[str, list[float]]:
    """5,000 random-vector rows of which every ``active_every``-th is active; returns title -> vector."""
    rng = random.Random(7)
    past = _now() - timedelta(days=1)
    vectors: dict[str, list[float]] = {}
    rows = []
    for i in range(_BULK_ROWS):
        vector = [rng.random() - 0.5 for _ in range(_DIMS)]
        vectors[f"job-{i}"] = vector
        rows.append(
            {
                "user_id": user_id,
                "source": "jsearch",
                "source_external_id": f"job-{i}",
                "title": f"job-{i}",
                "company_name": "Acme",
                "remote_type": "remote",
                "embedding": vector,
                "expired_at": None if i % active_every == 0 else past,
            },
        )
    await db.execute(insert(DiscoveredJob), rows)
    await db.execute(text("ANALYZE discovered_jobs"))
    return {title: vector for title, vector in vectors.items() if int(title[4:]) % active_every == 0}


async def _ranked_for(db: AsyncSession, user_id: uuid.UUID, query: list[float], top_n: int) -> list[str]:
    rows = await repo.list_unscored_with_embedding_ranked(
        db, user_id, profile_embedding=query, top_n=top_n,
    )
    return [r.title for r in rows]


_QUERY_SEEDS = (11, 12, 13)


def _query_vector(seed: int) -> list[float]:
    rng = random.Random(seed)
    return [rng.random() - 0.5 for _ in range(_DIMS)]


def _exact_top(active: dict[str, list[float]], query: list[float], top_n: int) -> list[str]:
    """Brute-force oracle: every active row's distance, nearest first."""
    return sorted(active, key=lambda title: _cosine_distance(active[title], query))[:top_n]


async def _plan(db: AsyncSession, uid: uuid.UUID, query: list[float]) -> str:
    """EXPLAIN of the real ranked statement, with the same session settings the repository applies."""
    await repo.probe_every_ivfflat_list(db)
    statement = repo.ranked_unscored_statement(uid, query, 20)
    compiled = statement.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True})
    rows = (await db.execute(text(f"EXPLAIN {compiled}"))).scalars().all()
    return "\n".join(rows)


@pytest.mark.asyncio
@pytest.mark.parametrize("seed", _QUERY_SEEDS)
async def test_ten_percent_active_returns_the_exact_top_n(
    db: AsyncSession, user_factory, seed: int,
) -> None:
    """At the default ``probes = 1`` the ivfflat index returned 6 of 20, and not the nearest ones."""
    uid = uuid.UUID((await user_factory())["id"])
    active = await _seed_bulk(db, uid, active_every=10)
    query = _query_vector(seed)

    returned = await _ranked_for(db, uid, query, 20)

    assert returned == _exact_top(active, query, 20)
    distances = [_cosine_distance(active[title], query) for title in returned]
    assert distances == sorted(distances)


@pytest.mark.asyncio
async def test_a_handful_of_active_rows_are_all_returned_nearest_first(
    db: AsyncSession, user_factory,
) -> None:
    """10 active rows in 5,000: probing one list found none of them."""
    uid = uuid.UUID((await user_factory())["id"])
    active = await _seed_bulk(db, uid, active_every=500)
    query = _query_vector(11)

    assert len(active) == 10
    assert await _ranked_for(db, uid, query, 20) == _exact_top(active, query, 20)


@pytest.mark.asyncio
async def test_exact_top_n_when_the_planner_is_made_to_use_the_vector_index(
    db: AsyncSession, user_factory,
) -> None:
    """With every list probed the planner prices the ivfflat scan above a user_id scan plus a sort,
    so it normally skips the vector index (exact anyway). Forcing the ordered index scan (no sort
    allowed) covers the plan a bigger table would take, where only ``ivfflat.probes`` keeps it exact."""
    uid = uuid.UUID((await user_factory())["id"])
    active = await _seed_bulk(db, uid, active_every=10)
    query = _query_vector(11)
    await db.execute(text("SET LOCAL enable_sort = off"))

    plan = await _plan(db, uid, query)
    returned = await _ranked_for(db, uid, query, 20)

    assert "ix_discovered_jobs_embedding" in plan, plan
    assert returned == _exact_top(active, query, 20)


@pytest.mark.asyncio
async def test_ivfflat_lists_constant_matches_the_live_index(db: AsyncSession) -> None:
    """Probing IVFFLAT_LISTS lists is exact only while it equals the index's ``lists``."""
    options = (
        await db.execute(
            text("SELECT reloptions FROM pg_class WHERE relname = 'ix_discovered_jobs_embedding'"),
        )
    ).scalar_one()

    assert f"lists={IVFFLAT_LISTS}" in options


@pytest.mark.asyncio
async def test_probes_setting_is_local_to_the_transaction(db: AsyncSession, user_factory) -> None:
    uid = uuid.UUID((await user_factory())["id"])
    await _job(db, uid, "one")
    await repo.list_unscored_with_embedding_ranked(db, uid, profile_embedding=_PROFILE, top_n=5)
    read = text("SELECT current_setting('ivfflat.probes', true)")
    inside = (await db.execute(read)).scalar_one()
    await db.rollback()
    after = (await db.execute(read)).scalar_one()

    assert inside == str(IVFFLAT_LISTS)
    assert after != str(IVFFLAT_LISTS)
