"""Tests for the discovery active-only inbox (dead-listing exclusion).

Covers the four guarantees of the active-only fix:

a. ``mark_missing_as_expired`` sets ``expired_at`` on a previously-seen
   posting that disappears from a successful, non-empty fetch — only for the
   saved search that fetched it, never another saved search's postings.
b. The guard: ``mark_missing_as_expired`` is a no-op on an empty seen-set
   (the service skips the call entirely on empty/failed cycles; this test
   asserts the repository's own defensive backstop too).
c. ``list_discovered`` (inbox + saved) excludes both ``expired_at``-set rows
   and rows whose ``source_expires_at`` is in the past, while keeping active
   rows; ``state="all"`` still returns everything.
d. ``fetch_source`` does NOT mass-expire the inbox when a cycle returns
   empty (end-to-end guard via a stubbed adapter).
e. Absence expires a posting only for sources that return their complete
   listing (Greenhouse / Lever); JSearch rows expire by age since last seen.

DB-backed; uses the rolled-back ``db`` session + ``user_factory`` fixtures.
"""
from __future__ import annotations

import uuid
from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.application.application import Application
from app.models.company.company import Company
from app.models.discovery.discovered_job import DiscoveredJob
from app.models.discovery.discovery_fetch import DiscoveryFetch
from app.models.discovery.discovery_source import DiscoverySource
from app.repositories.discovery import discovery_repository
from app.services.discovery import discovery_fetch_service


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _uid(user: dict) -> uuid.UUID:
    return uuid.UUID(user["id"])


async def _make_source(
    db: AsyncSession, user_id: uuid.UUID, *, source: str = "jsearch", name: str = "",
) -> DiscoverySource:
    src = DiscoverySource(user_id=user_id, source=source, name=name, config={})
    db.add(src)
    await db.flush()
    return src


async def _make_fetch(
    db: AsyncSession, src: DiscoverySource, *, started_at: datetime | None = None,
) -> DiscoveryFetch:
    """A completed fetch of ``src`` — the saved search that 'saw' a job."""
    fetch = DiscoveryFetch(
        user_id=src.user_id,
        discovery_source_id=src.id,
        source=src.source,
        started_at=started_at or _now(),
        status="success",
    )
    db.add(fetch)
    await db.flush()
    return fetch


async def _make_job(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    source: str = "jsearch",
    external_id: str,
    fetch: DiscoveryFetch | None = None,
    expired_at: datetime | None = None,
    source_expires_at: datetime | None = None,
    dismissed_at: datetime | None = None,
    saved_at: datetime | None = None,
    discovered_at: datetime | None = None,
) -> DiscoveredJob:
    job = DiscoveredJob(
        user_id=user_id,
        source=source,
        source_external_id=external_id,
        fetch_id=fetch.id if fetch is not None else None,
        title="Senior Backend Engineer",
        company_name="Acme",
        remote_type="remote",
        expired_at=expired_at,
        source_expires_at=source_expires_at,
        dismissed_at=dismissed_at,
        saved_at=saved_at,
        discovered_at=discovered_at,
    )
    db.add(job)
    await db.flush()
    return job


# ---------------------------------------------------------------------------
# (a) mark_missing_as_expired sets expired_at on vanished postings
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_mark_missing_expires_vanished_posting(
    db: AsyncSession, user_factory,
):
    user = await user_factory()
    uid = _uid(user)
    src = await _make_source(db, uid)
    fetch = await _make_fetch(db, src)

    kept = await _make_job(db, uid, external_id="still-here", fetch=fetch)
    gone = await _make_job(db, uid, external_id="vanished", fetch=fetch)

    # This fetch returned only "still-here" → "vanished" should expire.
    count = await discovery_repository.mark_missing_as_expired(
        db, user_id=uid, discovery_source_id=src.id, seen_external_ids=["still-here"],
    )

    await db.refresh(kept)
    await db.refresh(gone)

    assert count == 1
    assert gone.expired_at is not None
    assert kept.expired_at is None


@pytest.mark.asyncio
async def test_mark_missing_is_source_scoped(db: AsyncSession, user_factory):
    """A posting on a different source must not be expired by another
    source's fetch (greenhouse fetch can't expire a jsearch row)."""
    user = await user_factory()
    uid = _uid(user)
    js_fetch = await _make_fetch(db, await _make_source(db, uid, source="jsearch"))
    gh_src = await _make_source(db, uid, source="greenhouse")
    gh_fetch = await _make_fetch(db, gh_src)

    jsearch_job = await _make_job(
        db, uid, source="jsearch", external_id="js-1", fetch=js_fetch,
    )
    gh_job = await _make_job(
        db, uid, source="greenhouse", external_id="gh-1", fetch=gh_fetch,
    )

    # A greenhouse fetch that returned nothing matching gh-1's id.
    count = await discovery_repository.mark_missing_as_expired(
        db, user_id=uid, discovery_source_id=gh_src.id, seen_external_ids=["gh-2"],
    )

    await db.refresh(jsearch_job)
    await db.refresh(gh_job)

    assert count == 1
    assert gh_job.expired_at is not None
    # The jsearch row is untouched — different source.
    assert jsearch_job.expired_at is None


@pytest.mark.asyncio
async def test_mark_missing_is_saved_search_scoped(db: AsyncSession, user_factory):
    """Two saved searches on the SAME source: refreshing one must not expire
    the other's postings just because its fetch didn't return them."""
    user = await user_factory()
    uid = _uid(user)
    search_a = await _make_source(db, uid, name="Backend")
    search_b = await _make_source(db, uid, name="Frontend")
    job_a = await _make_job(
        db, uid, external_id="a-1", fetch=await _make_fetch(db, search_a),
    )
    job_b = await _make_job(
        db, uid, external_id="b-1", fetch=await _make_fetch(db, search_b),
    )

    # Search B's fetch returned only a new posting: b-1 vanished, a-1 was
    # never B's to judge.
    count = await discovery_repository.mark_missing_as_expired(
        db, user_id=uid, discovery_source_id=search_b.id, seen_external_ids=["b-2"],
    )

    await db.refresh(job_a)
    await db.refresh(job_b)

    assert count == 1
    assert job_b.expired_at is not None
    assert job_a.expired_at is None


@pytest.mark.asyncio
async def test_mark_missing_does_not_rechurn_already_expired(
    db: AsyncSession, user_factory,
):
    """An already-expired row keeps its original timestamp (active-only
    filter excludes ``expired_at IS NULL`` candidates)."""
    user = await user_factory()
    uid = _uid(user)
    original = _now() - timedelta(days=3)
    src = await _make_source(db, uid)
    already = await _make_job(
        db, uid, external_id="old", fetch=await _make_fetch(db, src),
        expired_at=original,
    )

    count = await discovery_repository.mark_missing_as_expired(
        db, user_id=uid, discovery_source_id=src.id, seen_external_ids=["something-else"],
    )

    await db.refresh(already)
    assert count == 0
    assert already.expired_at == original


# ---------------------------------------------------------------------------
# (b) the guard — empty seen-set is a no-op
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_mark_missing_empty_set_is_noop(db: AsyncSession, user_factory):
    """Empty seen-set must NOT mass-expire the inbox — repository backstop."""
    user = await user_factory()
    uid = _uid(user)
    src = await _make_source(db, uid)
    fetch = await _make_fetch(db, src)
    a = await _make_job(db, uid, external_id="a", fetch=fetch)
    b = await _make_job(db, uid, external_id="b", fetch=fetch)

    count = await discovery_repository.mark_missing_as_expired(
        db, user_id=uid, discovery_source_id=src.id, seen_external_ids=[],
    )

    await db.refresh(a)
    await db.refresh(b)
    assert count == 0
    assert a.expired_at is None
    assert b.expired_at is None


# ---------------------------------------------------------------------------
# (c) list_discovered excludes expired + past-source_expires_at rows
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_inbox_excludes_expired_and_past_expiry(
    db: AsyncSession, user_factory,
):
    user = await user_factory()
    uid = _uid(user)

    active = await _make_job(db, uid, external_id="active")
    expired = await _make_job(
        db, uid, external_id="expired", expired_at=_now(),
    )
    closed = await _make_job(
        db,
        uid,
        external_id="closed",
        source_expires_at=_now() - timedelta(hours=1),
    )
    future_close = await _make_job(
        db,
        uid,
        external_id="future",
        source_expires_at=_now() + timedelta(days=7),
    )

    rows = [job for job, _source_id in await discovery_repository.list_discovered(db, uid, state="inbox")]
    ids = {r.source_external_id for r in rows}

    assert "active" in ids
    assert "future" in ids  # future expiry is still active
    assert "expired" not in ids
    assert "closed" not in ids
    # silence unused-var linters; the rows are asserted via ids
    assert {active.id, future_close.id} == {
        r.id for r in rows if r.source_external_id in {"active", "future"}
    }
    assert expired.id and closed.id


@pytest.mark.asyncio
async def test_saved_view_excludes_expired(db: AsyncSession, user_factory):
    user = await user_factory()
    uid = _uid(user)
    now = _now()

    saved_active = await _make_job(
        db, uid, external_id="s-active", saved_at=now,
    )
    saved_expired = await _make_job(
        db, uid, external_id="s-expired", saved_at=now, expired_at=now,
    )
    saved_closed = await _make_job(
        db,
        uid,
        external_id="s-closed",
        saved_at=now,
        source_expires_at=now - timedelta(minutes=5),
    )

    rows = [job for job, _source_id in await discovery_repository.list_discovered(db, uid, state="saved")]
    ids = {r.source_external_id for r in rows}

    assert "s-active" in ids
    assert "s-expired" not in ids
    assert "s-closed" not in ids
    assert saved_active.id and saved_expired.id and saved_closed.id


@pytest.mark.asyncio
async def test_all_state_includes_expired(db: AsyncSession, user_factory):
    """state="all" deliberately returns expired/closed rows too."""
    user = await user_factory()
    uid = _uid(user)
    await _make_job(db, uid, external_id="active")
    await _make_job(db, uid, external_id="expired", expired_at=_now())
    await _make_job(
        db,
        uid,
        external_id="closed",
        source_expires_at=_now() - timedelta(hours=1),
    )

    rows = [job for job, _source_id in await discovery_repository.list_discovered(db, uid, state="all")]
    ids = {r.source_external_id for r in rows}

    assert {"active", "expired", "closed"} <= ids


# ---------------------------------------------------------------------------
# (d) fetch_source end-to-end guard — empty cycle does not mass-expire
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_fetch_empty_cycle_does_not_expire_inbox(
    db: AsyncSession, user_factory, monkeypatch: pytest.MonkeyPatch,
):
    """A successful but EMPTY fetch must leave existing active rows alone."""
    user = await user_factory()
    uid = _uid(user)
    src = await _make_source(db, uid, source="lever")
    existing = await _make_job(
        db, uid, source="lever", external_id="pre-existing", fetch=await _make_fetch(db, src),
    )

    _stub_adapter(monkeypatch, "lever", [])

    result = await discovery_fetch_service.fetch_source(uid, src.id)

    await db.refresh(existing)
    assert result["fetched_count"] == 0
    # The guard held — the pre-existing active row was NOT expired.
    assert existing.expired_at is None


def _posting(source: str, external_id: str) -> dict:
    return {
        "source": source,
        "source_external_id": external_id,
        "source_publisher": "LinkedIn",
        "source_url": "https://example.com/1",
        "title": "New Role",
        "company_name": "NewCo",
        "location": "Remote",
        "remote_type": "remote",
        "description": "desc",
        "posted_at": None,
        "source_expires_at": None,
        "salary_min": None,
        "salary_max": None,
        "salary_currency": "USD",
        "salary_period": None,
        "raw_payload": {"job_id": external_id},
    }


def _stub_adapter(
    monkeypatch: pytest.MonkeyPatch, source: str, postings: list[dict],
) -> None:
    """Replace what ``source``'s adapter fetches, keeping its declared traits."""
    if source == "greenhouse":

        async def _board(_config: dict) -> tuple[list[dict], str | None]:
            return postings, None

        monkeypatch.setattr(
            discovery_fetch_service,
            "_GREENHOUSE_ADAPTER",
            replace(discovery_fetch_service._GREENHOUSE_ADAPTER, fetch=_board),
        )
        return

    async def _fetch(_config: dict) -> list[dict]:
        return postings

    monkeypatch.setitem(
        discovery_fetch_service._ADAPTERS,
        source,
        replace(discovery_fetch_service._ADAPTERS[source], fetch=_fetch),
    )


@pytest.mark.asyncio
@pytest.mark.parametrize("source", ["greenhouse", "lever"])
async def test_fetch_of_complete_listing_expires_vanished(
    db: AsyncSession, user_factory, monkeypatch: pytest.MonkeyPatch, source: str,
):
    """A board returns every open posting, so an absent one was taken down."""
    user = await user_factory()
    uid = _uid(user)
    src = await _make_source(db, uid, source=source)
    vanished = await _make_job(
        db, uid, source=source, external_id="will-vanish",
        fetch=await _make_fetch(db, src),
    )
    _stub_adapter(monkeypatch, source, [_posting(source, "fresh-1")])

    result = await discovery_fetch_service.fetch_source(uid, src.id)

    await db.refresh(vanished)
    assert result["fetched_count"] == 1
    assert vanished.expired_at is not None


@pytest.mark.asyncio
async def test_jsearch_fetch_keeps_recently_seen_absent_postings(
    db: AsyncSession, user_factory, monkeypatch: pytest.MonkeyPatch,
):
    """JSearch returns one page of a ranked search: absent does not mean gone."""
    user = await user_factory()
    uid = _uid(user)
    src = await _make_source(db, uid)
    fetch = await _make_fetch(db, src)
    absent = await _make_job(db, uid, external_id="absent", fetch=fetch)
    saved = await _make_job(
        db, uid, external_id="saved", fetch=fetch, saved_at=_now(),
    )
    _stub_adapter(monkeypatch, "jsearch", [_posting("jsearch", "fresh-1")])

    await discovery_fetch_service.fetch_source(uid, src.id)

    await db.refresh(absent)
    await db.refresh(saved)
    assert absent.expired_at is None
    assert saved.expired_at is None


@pytest.mark.asyncio
async def test_jsearch_fetch_expires_postings_unseen_past_the_maximum_age(
    db: AsyncSession, user_factory, monkeypatch: pytest.MonkeyPatch,
):
    """Without a declared close date, age since the last sighting decides.

    "Last seen" is the last fetch that returned the posting, not when it was
    first discovered; a row with no fetch left falls back to discovery.
    """
    monkeypatch.setattr(settings, "discovery_max_unseen_days", 10)
    user = await user_factory()
    uid = _uid(user)
    long_ago = _now() - timedelta(days=11)
    recently = _now() - timedelta(days=9)
    src = await _make_source(db, uid)
    old_fetch = await _make_fetch(db, src, started_at=long_ago)
    recent_fetch = await _make_fetch(db, src, started_at=recently)

    stale = await _make_job(db, uid, external_id="stale", fetch=old_fetch)
    orphaned = await _make_job(
        db, uid, external_id="orphaned", discovered_at=long_ago,
    )
    seen_recently = await _make_job(
        db, uid, external_id="seen-recently", fetch=recent_fetch,
        discovered_at=long_ago,
    )
    declared_open = await _make_job(
        db, uid, external_id="declared-open", fetch=old_fetch,
        source_expires_at=_now() + timedelta(days=30),
    )
    returned = await _make_job(db, uid, external_id="returned", fetch=old_fetch)
    # Still listed, but the operator now filters it out, so it isn't re-saved.
    filtered = await _make_job(db, uid, external_id="filtered", fetch=old_fetch)
    board_row = await _make_job(
        db, uid, source="lever", external_id="board-row", discovered_at=long_ago,
    )
    other = _uid(await user_factory())
    other_users = await _make_job(
        db, other, external_id="other-user", discovered_at=long_ago,
    )
    src.config = {"excluded_keywords": ["blocked"]}
    _stub_adapter(monkeypatch, "jsearch", [
        _posting("jsearch", "returned"),
        {**_posting("jsearch", "filtered"), "title": "Blocked Role"},
    ])

    await discovery_fetch_service.fetch_source(uid, src.id)

    rows = (
        stale, orphaned, seen_recently, declared_open, returned, filtered,
        board_row, other_users,
    )
    for row in rows:
        await db.refresh(row)
    expired = {row.source_external_id for row in rows if row.expired_at is not None}
    assert expired == {"stale", "orphaned"}


@pytest.mark.asyncio
async def test_age_rule_never_expires_saved_or_promoted_rows(
    db: AsyncSession, user_factory, monkeypatch: pytest.MonkeyPatch,
):
    """What the user kept goes only by a real close date, however long unseen."""
    user = await user_factory()
    uid = _uid(user)
    src = await _make_source(db, uid)
    long_ago = _now() - timedelta(days=settings.discovery_max_unseen_days + 1)
    fetch = await _make_fetch(db, src, started_at=long_ago)
    company = Company(user_id=uid, name="Acme")
    db.add(company)
    await db.flush()
    application = Application(user_id=uid, company_id=company.id, role_title="Engineer")
    db.add(application)
    await db.flush()

    untouched = await _make_job(db, uid, external_id="untouched", fetch=fetch)
    saved = await _make_job(
        db, uid, external_id="saved", fetch=fetch, saved_at=long_ago,
    )
    promoted = await _make_job(db, uid, external_id="promoted", fetch=fetch)
    promoted.promoted_application_id = application.id
    promoted.promoted_at = long_ago
    # Saved, then dismissed: Restore must still be able to return it to Saved.
    parked = await _make_job(
        db, uid, external_id="parked", fetch=fetch, dismissed_at=long_ago,
    )
    parked.saved_before_dismissed_at = long_ago
    _stub_adapter(monkeypatch, "jsearch", [_posting("jsearch", "fresh-1")])

    await discovery_fetch_service.fetch_source(uid, src.id)

    rows = (untouched, saved, promoted, parked)
    for row in rows:
        await db.refresh(row)
    expired = {row.source_external_id for row in rows if row.expired_at is not None}
    assert expired == {"untouched"}
