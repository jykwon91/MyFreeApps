"""``upsert_postings`` keeps one row per posting across ids and sources.

JSearch lists one posting once per publisher, each under its own id, and a
repost gets a new id: on production one Nelnet posting was stored 7 times.
Every listing now carries a ``fingerprint`` and a ``content_hash``, and a twin
(same fingerprint and a matching description, another id or source) is
counted, not saved: what the user decided about the posting stands (for 90
days), an expired copy never blocks a live one, and nothing is scored twice.
Different postings that share company, title and location stay apart.
"""
from __future__ import annotations

import asyncio
import logging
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
from app.core.posting_fingerprint import cluster_hash, posting_fingerprint
from app.repositories.discovery import (
    discovery_posting_repository,
    discovery_prefilter_repository,
    discovery_repository,
)
from app.schemas.discovery.posting_upsert_counts import PostingUpsertCounts
from app.services.discovery.sources import greenhouse, jsearch
from tests import audited_write_seeds as seeds
from tests.discovery_twin_cases import (
    boilerplate_snippet,
    job_text,
    jsearch_job,
    nelnet_postings,
    nelnet_text,
    realistic_inbox,
    template_heavy_text,
)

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
         "absolute_url": "https://boards.greenhouse.io/nelnet/jobs/991",
         "content": job_text("nelnet-senior-swe", "nelnet"), **fields},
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
    """The scorer's candidate lists see one row per posting: a twin never becomes a row,
    and a retired copy (expired, unscored) is out of the inbox."""
    await _upsert(db, await _fetch(db, owner), nelnet_postings())
    await _seed_copy(db, owner, "nel-retired", expired_at=NOW - timedelta(days=1))
    await _upsert(db, await _fetch(db, owner), nelnet_postings(prefix="repost"))
    [row] = [row for row in await _rows(db, owner) if row.expired_at is None]
    row.embedding = [0.1] * 384
    await db.flush()

    fifo = await discovery_prefilter_repository.list_unscored_fifo_fallback(db, owner, top_n=50)
    ranked = await discovery_prefilter_repository.list_unscored_with_embedding_ranked(
        db, owner, profile_embedding=[0.1] * 384, top_n=50,
    )

    assert [job.id for job in fifo] == [job.id for job in ranked] == [row.id]


async def test_realistic_inbox_merges_only_the_clusters(db: AsyncSession, owner: uuid.UUID) -> None:
    postings, distinct = realistic_inbox()

    counts = await _upsert(db, await _fetch(db, owner), postings)

    assert (len(postings), distinct) == (146, 116)
    assert _tally(counts) == (distinct, 0, len(postings) - distinct, 0)
    rows = await _rows(db, owner)
    dell = sorted(row.location for row in rows if row.company_name == "Dell Technologies")
    assert dell == ["Austin, TX, US", "Round Rock, TX, US"]
    # Same company, title and location bucket, different postings: kept apart, each with its own hash.
    for company in ("Garmin", "Cerner Corporation", "Jobot"):
        twins = [row for row in rows if row.company_name == company]
        assert len(twins) == 2 and len({row.fingerprint for row in twins}) == 1, company
        assert len({row.content_hash for row in twins}) == 2, company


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
        company_name="Nelnet", location="Lincoln, NE", remote_type="remote",
        fingerprint=posting_fingerprint("Nelnet", "Remote Senior Software Engineer", "Lincoln, NE", "remote"),
        **{"description": nelnet_text("Dice"), **fields},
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
    db: AsyncSession, owner: uuid.UUID, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    """The backstop: if a decision ever rested on a stale read (every writer takes the user's
    posting lock, so none should), the twin index refuses the write and it counts as a twin."""
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])

    def holder_restored_after_the_lookup(*_: Any, **__: Any) -> str:
        return "refresh"  # The holder looked dismissed: the posting's hash looked free.

    monkeypatch.setattr(discovery_posting_repository, "decide", holder_restored_after_the_lookup)

    with caplog.at_level(logging.WARNING, logger=discovery_posting_repository.__name__):
        counts = await _upsert(db, await _fetch(db, owner), nelnet_postings()[1:2])

    assert _tally(counts) == (0, 0, 1, 0)
    assert [row.source_external_id for row in await _rows(db, owner)] == ["nel-0"]
    [record] = [r for r in caplog.records if "hit the twin index" in r.getMessage()]
    assert record.levelno == logging.WARNING
    assert "source=jsearch external_id=nel-1 holders=['nel-0']" in record.getMessage()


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


async def test_a_dismissal_older_than_the_window_does_not_hide_a_new_requisition(
    db: AsyncSession, owner: uuid.UUID,
) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [dismissed] = await _rows(db, owner)
    await discovery_repository.dismiss_discovered(db, dismissed)
    dismissed.dismissed_at = dismissed.updated_at = NOW - timedelta(days=120)
    await db.flush()

    counts = await _upsert(db, await _fetch(db, owner), nelnet_postings(prefix="relisted")[:2])

    assert _tally(counts) == (1, 0, 1, 0)
    live = [row for row in await _rows(db, owner) if row.dismissed_at is None]
    assert [row.source_external_id for row in live] == ["relisted-0"]
    assert live[0].content_hash not in (None, dismissed.content_hash)


async def test_a_listing_without_a_description_is_never_a_twin(db: AsyncSession, owner: uuid.UUID) -> None:
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    bare = jsearch._normalize(jsearch_job("bare", "Indeed", job_description=None))

    assert _tally(await _upsert(db, await _fetch(db, owner), [bare])) == (1, 0, 0, 0)
    assert len({row.content_hash for row in await _rows(db, owner)}) == 2


async def test_one_agency_s_two_clients_are_two_postings(db: AsyncSession, owner: uuid.UUID) -> None:
    postings = [
        jsearch._normalize(jsearch_job(
            f"jobot-{client}", "LinkedIn", employer_name="Jobot", job_title="Senior Software Engineer",
            job_city=None, job_state=None, job_description=job_text(client, "jobot"),
        ))
        for client in ("fintech", "health")
    ]

    assert _tally(await _upsert(db, await _fetch(db, owner), postings)) == (2, 0, 0, 0)
    rows = await _rows(db, owner)
    assert len({row.fingerprint for row in rows}) == 1 and len({row.content_hash for row in rows}) == 2


async def test_a_new_posting_never_takes_a_hash_that_moved_to_another_row(
    db: AsyncSession, owner: uuid.UUID,
) -> None:
    """A hash keyed on a row id can move away from that row (hand-over); a row refetched
    with other text gets a fresh hash, not that one, so the twin index never refuses it."""
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    retired = await _seed_copy(db, owner, "nel-3", expired_at=NOW - timedelta(days=1))
    took_its_hash = await _seed_copy(
        db, owner, "nel-4", description=job_text("another team", "nelnet"),
        content_hash=cluster_hash(retired.fingerprint, retired.id),
    )
    edited = jsearch._normalize(jsearch_job("nel-3", "Dice", job_description=job_text("rewritten", "nelnet")))

    counts = await _upsert(db, await _fetch(db, owner), [edited])

    assert _tally(counts) == (0, 1, 0, 0)
    await db.refresh(retired)
    hashes = {row.content_hash for row in await _rows(db, owner)}
    assert retired.expired_at is None and len(hashes) == 3 and took_its_hash.content_hash in hashes


async def test_a_boilerplate_snippet_stored_first_does_not_absorb_full_openings(
    db: AsyncSession, owner: uuid.UUID,
) -> None:
    """An aggregator's snippet of the employer's template, then two openings sharing that
    template (70%) with bodies of their own: three postings, none retired."""
    def acme(external_id: str, text: str) -> dict[str, Any]:
        return jsearch._normalize(jsearch_job(
            external_id, "Indeed", employer_name="Acme", job_title="Senior Software Engineer",
            job_description=text,
        ))

    await _upsert(db, await _fetch(db, owner), [acme("snippet", boilerplate_snippet())])
    counts = await _upsert(db, await _fetch(db, owner), [
        acme("payments", template_heavy_text("payments")), acme("search", template_heavy_text("search")),
    ])

    assert _tally(counts) == (2, 0, 0, 0)
    rows = await _rows(db, owner)
    assert len({row.content_hash for row in rows}) == 3 and {row.expired_at for row in rows} == {None}


async def test_an_application_from_before_the_window_does_not_hold_back_a_new_requisition(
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
    long_ago = NOW - timedelta(days=200)
    applied.promoted_application_id, applied.promoted_at = application.id, long_ago
    applied.expired_at = applied.updated_at = long_ago
    await db.flush()

    counts = await _upsert(db, await _fetch(db, owner), nelnet_postings(prefix="relisted")[:1])

    assert _tally(counts) == (1, 0, 0, 0)
    await db.refresh(applied)
    new = next(row for row in await _rows(db, owner) if row.id != applied.id)
    assert (applied.source_external_id, applied.expired_at) == ("nel-0", long_ago)
    assert new.content_hash not in (None, applied.content_hash)


async def test_an_expiry_sweep_renews_a_dismissal_s_window(db: AsyncSession, owner: uuid.UUID) -> None:
    """Pinned, as documented on ``suppresses``: the sweep writes the dismissed row, so its
    updated_at (read as "last listed") moves and the 90 days start again."""
    await _upsert(db, await _fetch(db, owner), nelnet_postings()[:1])
    [dismissed] = await _rows(db, owner)
    await discovery_repository.dismiss_discovered(db, dismissed)
    dismissed.dismissed_at = dismissed.updated_at = NOW - timedelta(days=120)
    await db.flush()

    expired = await discovery_repository.mark_unseen_as_expired(
        db, user_id=owner, source="jsearch", last_seen_before=NOW + timedelta(days=1), seen_external_ids=[],
    )

    assert expired == 1
    await db.refresh(dismissed)
    assert dismissed.updated_at >= NOW
    assert _tally(await _upsert(db, await _fetch(db, owner), nelnet_postings(prefix="relisted")[:1])) == (
        0, 0, 1, 0,
    )


async def test_a_copy_of_a_copy_held_back_is_not_held_back_by_it(db: AsyncSession, owner: uuid.UUID) -> None:
    """Dismissed D (text C+X); H (C+X+Y) is a copy of it, held back; R (C+Y) matches H only,
    and H was never stored: R is a posting of its own (the backfill decides the same)."""
    c, x, y = (job_text(seed, words=60).split(". ")[0] for seed in ("c", "x", "y"))

    def listing(external_id: str, text: str) -> dict[str, Any]:
        return jsearch._normalize(jsearch_job(external_id, "Indeed", job_description=text))

    await _upsert(db, await _fetch(db, owner), [listing("dismissed", f"{c} {x}")])
    [dismissed] = await _rows(db, owner)
    await discovery_repository.dismiss_discovered(db, dismissed)

    counts = await _upsert(db, await _fetch(db, owner), [
        listing("scored", f"{c} {x} {y}"), listing("inbox", f"{c} {y}"),
    ])

    assert _tally(counts) == (1, 0, 1, 0)
    assert sorted(row.source_external_id for row in await _rows(db, owner)) == ["dismissed", "inbox"]
