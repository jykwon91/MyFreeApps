"""``upsert_postings`` keeps one row per posting across ids and sources.

JSearch lists one posting once per publisher, each under its own id, and a
repost gets a new id: on production one Nelnet posting was stored 7 times.
Every posting now carries a ``content_hash``, and a twin (same hash, another
id or source) is counted, not saved: what the user decided about the posting
stands, an expired copy never blocks a live one, and nothing is scored twice.
"""
from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.models.application.application import Application
from app.models.company.company import Company
from app.models.discovery.discovered_job import DiscoveredJob
from app.models.discovery.discovery_fetch import DiscoveryFetch
from app.models.discovery.discovery_source import DiscoverySource
from app.repositories.discovery import discovery_posting_repository, discovery_repository
from app.schemas.discovery.posting_upsert_counts import PostingUpsertCounts
from app.services.discovery.sources import greenhouse, jsearch
from tests import audited_write_seeds as seeds
from tests.discovery_twin_cases import jsearch_job, nelnet_postings, realistic_inbox

NOW = datetime.now(timezone.utc)


async def _fetch(db: AsyncSession, user_id: uuid.UUID, source: str = "jsearch") -> DiscoveryFetch:
    search = DiscoverySource(user_id=user_id, source=source, name=uuid.uuid4().hex, config={})
    db.add(search)
    await db.flush()
    fetch = DiscoveryFetch(user_id=user_id, discovery_source_id=search.id, source=source, started_at=NOW)
    db.add(fetch)
    await db.flush()
    return fetch


async def _upsert(db: AsyncSession, fetch: DiscoveryFetch, postings: list[dict[str, Any]]) -> PostingUpsertCounts:
    return await discovery_posting_repository.upsert_postings(
        db, user_id=fetch.user_id, fetch_id=fetch.id, postings=postings,
    )


async def _rows(db: AsyncSession, user_id: uuid.UUID) -> list[DiscoveredJob]:
    result = await db.execute(
        select(DiscoveredJob).where(DiscoveredJob.user_id == user_id)
        .order_by(DiscoveredJob.created_at).execution_options(populate_existing=True),
    )
    return list(result.scalars())


def _tally(counts: PostingUpsertCounts) -> tuple[int, int, int, int]:
    return counts.new, counts.updated, counts.twins, counts.failed


def _board_posting(**fields: Any) -> dict[str, Any]:
    return greenhouse._normalize(
        {"id": 991, "title": "Senior Software Engineer (Remote)", "location": {"name": "Remote - US"},
         "absolute_url": "https://boards.greenhouse.io/nelnet/jobs/991", **fields},
        company_name="Nelnet, Inc.",
    )


@pytest.fixture()
async def owner(db: AsyncSession) -> uuid.UUID:
    return (await seeds.user(db)).id


async def test_the_measured_cluster_is_stored_once(db: AsyncSession, owner: uuid.UUID) -> None:
    fetch = await _fetch(db, owner)

    counts = await _upsert(db, fetch, nelnet_postings())

    assert _tally(counts) == (1, 0, 6, 0)
    [row] = await _rows(db, owner)
    assert (row.source_external_id, row.source_publisher) == ("nel-0", "LinkedIn")
    assert row.content_hash is not None and len(row.content_hash) == 64


async def test_refetching_the_cluster_updates_its_row_and_counts_the_rest_as_twins(
    db: AsyncSession, owner: uuid.UUID,
) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings())
    second = await _fetch(db, owner)

    counts = await _upsert(db, second, nelnet_postings())

    assert _tally(counts) == (0, 1, 6, 0)
    [row] = await _rows(db, owner)
    assert row.fetch_id == second.id


async def test_twins_are_never_scored_twice(db: AsyncSession, owner: uuid.UUID) -> None:
    """Scoring reads rows, and a twin never becomes a row, so it is never charged."""
    await _upsert(db, await _fetch(db, owner), nelnet_postings())
    await _upsert(db, await _fetch(db, owner), nelnet_postings(prefix="repost"))

    assert len(await discovery_repository.list_unscored_for_user(db, owner)) == 1


async def test_realistic_inbox_merges_only_the_clusters(db: AsyncSession, owner: uuid.UUID) -> None:
    postings, distinct = realistic_inbox()

    counts = await _upsert(db, await _fetch(db, owner), postings)

    assert (len(postings), distinct) == (146, 120)
    assert _tally(counts) == (distinct, 0, len(postings) - distinct, 0)
    rows = await _rows(db, owner)
    dell = sorted(row.location for row in rows if row.company_name == "Dell Technologies")
    assert dell == ["Austin, TX, US", "Round Rock, TX, US"]


async def test_the_same_title_in_another_city_is_a_separate_posting(db: AsyncSession, owner: uuid.UUID) -> None:
    postings = [
        jsearch._normalize(jsearch_job(
            f"j-{city}", "LinkedIn", job_title="Senior Software Engineer", job_city=city, job_is_remote=False,
        ))
        for city in ("Lincoln", "Omaha")
    ]

    assert _tally(await _upsert(db, await _fetch(db, owner), postings)) == (2, 0, 0, 0)


async def test_a_twin_of_a_dismissed_posting_stays_out(db: AsyncSession, owner: uuid.UUID) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [dismissed] = await _rows(db, owner)
    await discovery_repository.dismiss_discovered(db, dismissed, reason="not_interested")

    counts = await _upsert(db, await _fetch(db, owner), nelnet_postings(prefix="repost"))

    assert _tally(counts) == (0, 0, 7, 0)
    [row] = await _rows(db, owner)
    assert (row.id, row.dismissed_reason) == (dismissed.id, "not_interested")
    assert row.dismissed_at is not None


async def test_a_twin_of_a_dismissed_and_expired_posting_stays_out(db: AsyncSession, owner: uuid.UUID) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [dismissed] = await _rows(db, owner)
    await discovery_repository.dismiss_discovered(db, dismissed)
    dismissed.expired_at = NOW - timedelta(days=30)
    await db.flush()

    counts = await _upsert(db, await _fetch(db, owner), nelnet_postings(prefix="repost")[:1])

    assert _tally(counts) == (0, 0, 1, 0)
    assert [row.id for row in await _rows(db, owner)] == [dismissed.id]


async def test_a_twin_of_an_applied_posting_stays_out(db: AsyncSession, owner: uuid.UUID) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [applied] = await _rows(db, owner)
    company = Company(user_id=owner, name="Nelnet")
    db.add(company)
    await db.flush()
    application = Application(user_id=owner, company_id=company.id, role_title="Senior Software Engineer")
    db.add(application)
    await db.flush()
    applied.promoted_application_id, applied.promoted_at = application.id, NOW
    await db.flush()

    counts = await _upsert(db, await _fetch(db, owner), nelnet_postings(prefix="repost")[:1])

    assert _tally(counts) == (0, 0, 1, 0)
    assert [row.id for row in await _rows(db, owner)] == [applied.id]


@pytest.mark.parametrize("gone", ["expired", "closed"])
async def test_a_repost_brings_back_the_expired_row_with_its_score_and_save(
    db: AsyncSession, owner: uuid.UUID, gone: str,
) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [old] = await _rows(db, owner)
    old.score, old.score_reason, old.scored_at, old.saved_at = 82, "Strong fit", NOW, NOW
    if gone == "expired":
        old.expired_at = NOW - timedelta(days=2)
    else:
        old.source_expires_at = NOW - timedelta(days=2)
    await db.flush()
    repost = await _fetch(db, owner)

    counts = await _upsert(db, repost, [jsearch._normalize(jsearch_job(
        "repost-1", "Indeed", job_offer_expiration_datetime_utc="2027-01-31T00:00:00.000Z",
    ))])

    assert _tally(counts) == (0, 1, 0, 0)
    [row] = await _rows(db, owner)
    assert row.id == old.id
    assert (row.source_external_id, row.source_publisher, row.fetch_id) == ("repost-1", "Indeed", repost.id)
    assert (row.expired_at, row.source_expires_at) == (None, datetime(2027, 1, 31, tzinfo=timezone.utc))
    assert (row.score, row.saved_at) == (82, NOW)


async def test_the_company_board_takes_over_an_aggregator_row(db: AsyncSession, owner: uuid.UUID) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [aggregated] = await _rows(db, owner)
    aggregated.score, aggregated.saved_at = 75, NOW
    await db.flush()
    board_fetch = await _fetch(db, owner, "greenhouse")

    counts = await _upsert(db, board_fetch, [_board_posting()])

    assert _tally(counts) == (0, 0, 1, 0)
    assert counts.twin_holder_external_ids == ["991"]
    [row] = await _rows(db, owner)
    assert row.id == aggregated.id
    assert (row.source, row.source_external_id, row.source_url, row.fetch_id) == (
        "greenhouse", "991", "https://boards.greenhouse.io/nelnet/jobs/991", board_fetch.id,
    )
    assert (row.score, row.saved_at) == (75, NOW)

    # The aggregator's copies are twins of the board's row from now on.
    assert _tally(await _upsert(db, await _fetch(db, owner), nelnet_postings())) == (0, 0, 7, 0)
    assert (await _rows(db, owner))[0].source == "greenhouse"


async def test_an_aggregator_twin_keeps_the_board_row_and_fills_its_salary(
    db: AsyncSession, owner: uuid.UUID,
) -> None:
    board_fetch = await _fetch(db, owner, "greenhouse")
    await _upsert(db, board_fetch, [_board_posting()])
    paid = jsearch._normalize(jsearch_job(
        "nel-0", "LinkedIn", job_min_salary=150000, job_max_salary=180000, job_salary_period="YEAR",
    ))

    counts = await _upsert(db, await _fetch(db, owner), [paid])

    assert _tally(counts) == (0, 0, 1, 0)
    assert counts.twin_holder_external_ids == ["991"]
    [row] = await _rows(db, owner)
    assert (row.source, row.fetch_id) == ("greenhouse", board_fetch.id)
    assert (row.salary_min, row.salary_max, row.salary_currency, row.salary_period) == (
        150000, 180000, "USD", "annual",
    )


async def test_a_same_source_twin_counts_as_seeing_the_row_again(db: AsyncSession, owner: uuid.UUID) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    later = await _fetch(db, owner)

    counts = await _upsert(db, later, nelnet_postings()[1:2])

    assert counts.twin_holder_external_ids == ["nel-0"]
    [row] = await _rows(db, owner)
    assert (row.source_external_id, row.fetch_id) == ("nel-0", later.id)


async def _seed_copy(db: AsyncSession, owner: uuid.UUID, external_id: str, **fields: Any) -> DiscoveredJob:
    """A stored copy of the Nelnet posting with no hash: a row merged away by the backfill."""
    copy = DiscoveredJob(
        user_id=owner, source="jsearch", source_external_id=external_id, title="Remote Senior Software Engineer",
        company_name="Nelnet", location="Lincoln, NE", remote_type="remote", **fields,
    )
    db.add(copy)
    await db.flush()
    return copy


async def test_a_merged_copy_refetched_while_its_twin_is_listed_stays_retired(
    db: AsyncSession, owner: uuid.UUID,
) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    copy = await _seed_copy(db, owner, "nel-3", expired_at=NOW - timedelta(hours=1))
    expired_at = copy.expired_at

    counts = await _upsert(db, await _fetch(db, owner), nelnet_postings()[3:4])

    assert _tally(counts) == (0, 0, 1, 0)
    await db.refresh(copy)
    assert (copy.expired_at, copy.content_hash) == (expired_at, None)


async def test_a_listed_copy_with_no_hash_is_retired_when_its_twin_holds_the_posting(
    db: AsyncSession, owner: uuid.UUID,
) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    copy = await _seed_copy(db, owner, "nel-3")

    assert _tally(await _upsert(db, await _fetch(db, owner), nelnet_postings()[3:4])) == (0, 0, 1, 0)
    await db.refresh(copy)
    assert copy.expired_at is not None


async def test_a_saved_copy_is_never_retired(db: AsyncSession, owner: uuid.UUID) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    copy = await _seed_copy(db, owner, "nel-3", saved_at=NOW)

    assert _tally(await _upsert(db, await _fetch(db, owner), nelnet_postings()[3:4])) == (0, 1, 0, 0)
    await db.refresh(copy)
    assert (copy.expired_at, copy.saved_at, copy.content_hash) == (None, NOW, None)


async def test_a_live_copy_takes_the_posting_from_an_expired_holder(db: AsyncSession, owner: uuid.UUID) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [holder] = await _rows(db, owner)
    holder.expired_at = NOW - timedelta(days=1)
    copy = await _seed_copy(db, owner, "nel-3", expired_at=NOW - timedelta(days=3))
    content_hash = holder.content_hash

    assert _tally(await _upsert(db, await _fetch(db, owner), nelnet_postings()[3:4])) == (0, 1, 0, 0)
    await db.refresh(copy)
    await db.refresh(holder)
    assert (copy.expired_at, copy.content_hash) == (None, content_hash)
    assert holder.content_hash is None and holder.expired_at is not None


async def test_a_copy_of_a_dismissed_posting_is_retired(db: AsyncSession, owner: uuid.UUID) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [dismissed] = await _rows(db, owner)
    await discovery_repository.dismiss_discovered(db, dismissed)
    copy = await _seed_copy(db, owner, "nel-3")

    assert _tally(await _upsert(db, await _fetch(db, owner), nelnet_postings()[3:4])) == (0, 0, 1, 0)
    await db.refresh(copy)
    assert copy.expired_at is not None and copy.dismissed_at is None


async def test_a_posting_with_no_fingerprint_is_saved_as_before(db: AsyncSession, owner: uuid.UUID) -> None:
    blank = [jsearch._normalize({"job_id": f"blank-{i}"}) for i in range(2)]

    assert _tally(await _upsert(db, await _fetch(db, owner), blank)) == (2, 0, 0, 0)
    assert {row.content_hash for row in await _rows(db, owner)} == {None}


async def test_a_twin_stored_between_the_lookup_and_the_insert_is_a_twin_not_a_failure(
    db: AsyncSession, owner: uuid.UUID, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Triage (Save / Restore) can clear a twin's dismissal after the fetch looked: the
    insert then violates the twin index, and that counts as a twin."""
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    real_lock_rows = discovery_posting_repository.lock_rows

    async def lookup_misses_the_twin(session: AsyncSession, model: Any, *criteria: Any) -> list[Any]:
        rows = await real_lock_rows(session, model, *criteria)
        hash_lookup = any("content_hash" in str(criterion) for criterion in criteria)
        return [] if hash_lookup else rows

    monkeypatch.setattr(discovery_posting_repository, "lock_rows", lookup_misses_the_twin)

    counts = await _upsert(db, await _fetch(db, owner), nelnet_postings()[1:2])

    assert _tally(counts) == (0, 0, 1, 0)
    assert [row.source_external_id for row in await _rows(db, owner)] == ["nel-0"]


async def test_two_fetches_of_one_user_write_their_postings_one_at_a_time(
    db: AsyncSession, db_engine: AsyncEngine, owner: uuid.UUID,
) -> None:
    """The second waits for the first to commit, then finds its row: a twin, never a deadlock."""
    fetch = await _fetch(db, owner)
    await db.commit()
    sessions = async_sessionmaker(db_engine, expire_on_commit=False)
    first_copy, second_copy = nelnet_postings()[:2]

    async with sessions() as first, sessions() as second:
        assert _tally(await _upsert(first, fetch, [first_copy])) == (1, 0, 0, 0)
        racing = asyncio.create_task(_upsert(second, fetch, [second_copy]))
        await asyncio.sleep(0.3)
        assert not racing.done(), "the second fetch didn't wait for the first one's postings"
        await first.commit()
        assert _tally(await asyncio.wait_for(racing, timeout=5)) == (0, 0, 1, 0)
        await second.commit()

    assert [row.source_external_id for row in await _rows(db, owner)] == ["nel-0"]


async def test_a_board_row_refetched_as_a_twin_of_an_aggregator_copy_takes_the_posting(
    db: AsyncSession, owner: uuid.UUID,
) -> None:
    """A board posting retitled to match an aggregator copy: the board's row takes the slot
    (and the copy's score, so it isn't scored again); the copy is retired."""
    board_fetch = await _fetch(db, owner, "greenhouse")
    await _upsert(db, board_fetch, [_board_posting(title="Software Engineer III")])
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    board, aggregated = await _rows(db, owner)
    aggregated.score, aggregated.score_reason, aggregated.scored_at = 77, "Good fit", NOW
    await db.flush()
    content_hash = aggregated.content_hash

    counts = await _upsert(db, await _fetch(db, owner, "greenhouse"), [_board_posting()])

    assert _tally(counts) == (0, 1, 0, 0)
    await db.refresh(board)
    await db.refresh(aggregated)
    assert (board.source_external_id, board.content_hash, board.expired_at, board.score) == (
        "991", content_hash, None, 77,
    )
    assert (aggregated.content_hash, aggregated.expired_at is not None) == (None, True)


async def test_a_board_row_does_not_take_a_saved_aggregator_copy(db: AsyncSession, owner: uuid.UUID) -> None:
    await _upsert(db, await _fetch(db, owner, "greenhouse"), [_board_posting(title="Software Engineer III")])
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    board, aggregated = await _rows(db, owner)
    aggregated.saved_at = NOW
    await db.flush()

    counts = await _upsert(db, await _fetch(db, owner, "greenhouse"), [_board_posting()])

    assert _tally(counts) == (0, 0, 1, 0)
    await db.refresh(board)
    await db.refresh(aggregated)
    assert board.expired_at is not None
    assert (aggregated.source, aggregated.saved_at, aggregated.expired_at) == ("jsearch", NOW, None)


async def test_a_live_copy_carries_the_save_of_an_expired_holder(db: AsyncSession, owner: uuid.UUID) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [holder] = await _rows(db, owner)
    holder.saved_at, holder.expired_at = NOW, NOW - timedelta(days=1)
    copy = await _seed_copy(db, owner, "nel-3", expired_at=NOW - timedelta(days=3))

    assert _tally(await _upsert(db, await _fetch(db, owner), nelnet_postings()[3:4])) == (0, 1, 0, 0)
    await db.refresh(copy)
    await db.refresh(holder)
    assert (copy.saved_at, copy.expired_at, copy.content_hash is not None) == (NOW, None, True)
    assert (holder.saved_at, holder.content_hash) == (None, None)


async def test_an_applied_row_keeps_its_listing_when_the_board_lists_its_twin(
    db: AsyncSession, owner: uuid.UUID,
) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [applied] = await _rows(db, owner)
    company = Company(user_id=owner, name="Nelnet")
    db.add(company)
    await db.flush()
    application = Application(user_id=owner, company_id=company.id, role_title="Senior Software Engineer")
    db.add(application)
    await db.flush()
    applied.promoted_application_id, applied.promoted_at = application.id, NOW
    await db.flush()

    assert _tally(await _upsert(db, await _fetch(db, owner, "greenhouse"), [_board_posting()])) == (0, 0, 1, 0)
    [row] = await _rows(db, owner)
    assert (row.source, row.source_external_id) == ("jsearch", "nel-0")


async def test_a_saved_copy_takes_the_posting_from_an_expired_holder(db: AsyncSession, owner: uuid.UUID) -> None:
    """Otherwise the next repost would bring the holder back and list the posting twice."""
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [holder] = await _rows(db, owner)
    holder.expired_at = NOW - timedelta(days=1)
    saved = await _seed_copy(db, owner, "nel-3", saved_at=NOW)
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[3:4])

    counts = await _upsert(db, await _fetch(db, owner), nelnet_postings(prefix="repost")[:1])

    assert _tally(counts) == (0, 0, 1, 0)
    live = [row for row in await _rows(db, owner) if row.expired_at is None]
    assert [(row.id, row.saved_at) for row in live] == [(saved.id, NOW)]
