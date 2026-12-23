"""Every write to a user's discovered postings takes the per-user posting lock a fetch takes.

A fetch locks rows as it writes them, and a triage write locks its row, then the
twin holding the posting: in opposite orders the two would deadlock. So Dismiss,
Save, Restore, Apply, the fetch's upserts and expiry sweeps, and the deletes that
clear a posting's application link all take ``lock_users_postings`` first: each
waits for a running fetch of the same user, and for no one else's.
"""
from __future__ import annotations

import asyncio
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import replace
from datetime import datetime, timezone
from typing import Any

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.models.discovery.discovered_job import DiscoveredJob
from app.models.discovery.discovery_source import DiscoverySource
from app.repositories.discovery import discovery_duplicate_repository, discovery_posting_repository
from app.services.application import application_service
from app.services.company import company_service
from app.services.discovery import discovery_fetch_service, discovery_inbox_service, discovery_promote_service
from app.services.discovery.sources import jsearch
from tests import audited_write_seeds as seeds
from tests.discovery_twin_cases import jsearch_job

NOW = datetime.now(timezone.utc)

# A write, ready to run: the user whose postings it touches, and the call (truthy when done).
Prepared = tuple[uuid.UUID, Callable[[], Awaitable[Any]]]


async def _job(db: AsyncSession, *, dismissed: bool) -> DiscoveredJob:
    owner = await seeds.user(db)
    job = DiscoveredJob(
        user_id=owner.id, source="jsearch", source_external_id="j-1", title="Engineer", company_name="Nelnet",
        dismissed_at=NOW if dismissed else None,
    )
    db.add(job)
    return job


async def _dismiss(db: AsyncSession, *_: Any) -> Prepared:
    job = await _job(db, dismissed=False)
    return job.user_id, lambda: discovery_inbox_service.dismiss_discovered(job.id, job.user_id)


async def _save(db: AsyncSession, *_: Any) -> Prepared:
    job = await _job(db, dismissed=False)
    return job.user_id, lambda: discovery_inbox_service.save_discovered(job.id, job.user_id)


async def _restore(db: AsyncSession, *_: Any) -> Prepared:
    job = await _job(db, dismissed=True)
    return job.user_id, lambda: discovery_inbox_service.undo_dismiss_for_user(job.id, job.user_id)


async def _apply(db: AsyncSession, *_: Any) -> Prepared:
    job = await _job(db, dismissed=False)
    return job.user_id, lambda: discovery_promote_service.promote_discovered_job(job.user_id, job.id)


async def _upsert(db: AsyncSession, engine: AsyncEngine, _monkeypatch: pytest.MonkeyPatch) -> Prepared:
    fetch = await seeds.discovery_fetch(db)

    async def write() -> bool:
        async with async_sessionmaker(engine)() as session:
            await discovery_posting_repository.upsert_postings(
                session, user_id=fetch.user_id, fetch_id=fetch.id,
                postings=[jsearch._normalize(jsearch_job("j-1", "LinkedIn"))],
            )
            await session.commit()
        return True

    return fetch.user_id, write


async def _fetch_with_nothing_to_save(
    db: AsyncSession, _engine: AsyncEngine, monkeypatch: pytest.MonkeyPatch,
) -> Prepared:
    """No postings to upsert: what writes is the expiry sweep."""
    owner = await seeds.user(db)
    search = DiscoverySource(user_id=owner.id, source="jsearch", config={"query": "x"})
    db.add(search)

    async def _nothing(_config: dict) -> list[dict]:
        return []

    monkeypatch.setitem(
        discovery_fetch_service._ADAPTERS, "jsearch",
        replace(discovery_fetch_service._ADAPTERS["jsearch"], fetch=_nothing),
    )
    return owner.id, lambda: discovery_fetch_service.fetch_source(owner.id, search.id)


async def _delete_application(db: AsyncSession, *_: Any) -> Prepared:
    application = await seeds.application(db)
    return application.user_id, lambda: application_service.soft_delete_application(
        application.user_id, application.id,
    )


async def _delete_company(db: AsyncSession, *_: Any) -> Prepared:
    company = await seeds.company(db)
    return company.user_id, lambda: company_service.delete_company(company.user_id, company.id)


_WRITES: dict[str, Callable[[AsyncSession, AsyncEngine, pytest.MonkeyPatch], Awaitable[Prepared]]] = {
    "dismiss": _dismiss,
    "save": _save,
    "restore": _restore,
    "apply": _apply,
    "upsert postings": _upsert,
    "fetch sweep": _fetch_with_nothing_to_save,
    "delete application": _delete_application,
    "delete company": _delete_company,
}


@pytest.mark.parametrize("write", _WRITES)
async def test_a_posting_write_waits_for_a_fetch_holding_the_user_s_postings(
    db: AsyncSession, db_engine: AsyncEngine, monkeypatch: pytest.MonkeyPatch, write: str,
) -> None:
    user_id, run = await _WRITES[write](db, db_engine, monkeypatch)
    await db.commit()

    sessions = async_sessionmaker(db_engine)
    async with sessions() as fetch, sessions() as observer:
        await discovery_duplicate_repository.lock_users_postings(fetch, user_id)
        pending = asyncio.create_task(run())
        await asyncio.wait_for(_until_an_advisory_lock_is_awaited(observer), timeout=5)
        assert not pending.done(), f"{write} didn't wait for the fetch's posting lock"
        await fetch.commit()
        assert await asyncio.wait_for(pending, timeout=5)


async def test_another_user_s_fetch_does_not_hold_up_a_write(db: AsyncSession, db_engine: AsyncEngine) -> None:
    other = await seeds.user(db)
    job = await _job(db, dismissed=False)
    await db.commit()

    async with async_sessionmaker(db_engine)() as fetch:
        await discovery_duplicate_repository.lock_users_postings(fetch, other.id)
        assert await asyncio.wait_for(discovery_inbox_service.dismiss_discovered(job.id, job.user_id), timeout=5)
        await fetch.rollback()


async def _until_an_advisory_lock_is_awaited(observer: AsyncSession) -> None:
    waiting = text("SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND NOT granted")
    while not (await observer.execute(waiting)).scalar_one():
        await observer.rollback()  # A fresh snapshot of pg_locks each time.
        await asyncio.sleep(0.01)
