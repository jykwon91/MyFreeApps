"""``discovery_posting_repository.upsert_postings`` new-vs-updated accounting.

The counts end up in the refresh response (``new_count`` / ``updated_count``),
in ``discovery_fetches`` and in the fetch log. A row is "new" when its
``created_at`` equals its ``updated_at``; the two used to come from two
separate ``datetime.now()`` calls, so roughly one fresh posting in five was
miscounted as an update. Many rows per call make that miss certain to show.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.discovery.discovered_job import DiscoveredJob
from app.models.discovery.discovery_fetch import DiscoveryFetch
from app.models.discovery.discovery_source import DiscoverySource
from app.repositories.discovery import discovery_posting_repository
from app.services.discovery.sources import jsearch

_BATCH = 60


def _posting(external_id: str) -> dict[str, Any]:
    return {
        "source": "jsearch",
        "source_external_id": external_id,
        # A title of its own, or every posting would be a twin of the first.
        "title": f"Backend Engineer {external_id}",
        "company_name": "Acme",
        "raw_payload": {},
    }


async def _make_source(db: AsyncSession, user_id: uuid.UUID) -> DiscoverySource:
    src = DiscoverySource(user_id=user_id, source="jsearch", config={})
    db.add(src)
    await db.flush()
    return src


async def _make_fetch(db: AsyncSession, src: DiscoverySource) -> DiscoveryFetch:
    fetch = DiscoveryFetch(
        user_id=src.user_id,
        discovery_source_id=src.id,
        source="jsearch",
        started_at=datetime.now(timezone.utc),
    )
    db.add(fetch)
    await db.flush()
    return fetch


@pytest.mark.asyncio
async def test_fresh_postings_all_count_as_new(db: AsyncSession, user_factory) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    fetch = await _make_fetch(db, await _make_source(db, user_id))

    counts = await discovery_posting_repository.upsert_postings(
        db,
        user_id=user_id,
        fetch_id=fetch.id,
        postings=[_posting(f"ext-{i}") for i in range(_BATCH)],
    )

    assert (counts.new, counts.updated, counts.twins, counts.failed) == (_BATCH, 0, 0, 0)


@pytest.mark.asyncio
async def test_refetched_postings_all_count_as_updated(
    db: AsyncSession, user_factory,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    src = await _make_source(db, user_id)
    first = await _make_fetch(db, src)
    postings = [_posting(f"ext-{i}") for i in range(_BATCH)]
    await discovery_posting_repository.upsert_postings(
        db, user_id=user_id, fetch_id=first.id, postings=postings,
    )
    second = await _make_fetch(db, src)

    counts = await discovery_posting_repository.upsert_postings(
        db,
        user_id=user_id,
        fetch_id=second.id,
        postings=[*postings, _posting("ext-brand-new")],
    )

    assert (counts.new, counts.updated, counts.twins, counts.failed) == (1, _BATCH, 0, 0)


@pytest.mark.asyncio
@pytest.mark.parametrize(("country", "expected"), [("DE", None), ("GB", "GBP"), ("US", "USD")])
async def test_jsearch_salary_currency_is_stored_as_the_adapter_decided(
    db: AsyncSession, user_factory, country: str, expected: str | None,
) -> None:
    """Through the real upsert: an unknown currency is NULL, never the old 'USD' column default."""
    user_id = uuid.UUID((await user_factory())["id"])
    fetch = await _make_fetch(db, await _make_source(db, user_id))
    posting = jsearch._normalize({
        "job_id": f"cur-{country}", "job_title": "Engineer", "employer_name": "Acme",
        "job_country": country, "job_min_salary": 50000, "job_max_salary": 60000, "job_salary_period": "YEAR",
    })

    await discovery_posting_repository.upsert_postings(db, user_id=user_id, fetch_id=fetch.id, postings=[posting])

    stored = await db.scalar(select(DiscoveredJob.salary_currency).where(DiscoveredJob.user_id == user_id))
    assert stored == expected
