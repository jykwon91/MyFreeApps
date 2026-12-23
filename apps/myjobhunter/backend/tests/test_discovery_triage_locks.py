"""Triage writes (Dismiss, Save, Restore, Apply) take the per-user posting lock a fetch takes.

A fetch locks rows as it writes them, and a triage write locks its row, then the
twin holding the posting: in opposite orders the two would deadlock. Both take
``lock_users_postings`` first, so a triage write waits for a running fetch.
"""
from __future__ import annotations

import asyncio
import uuid
from collections.abc import Awaitable, Callable
from datetime import datetime, timezone
from typing import Any

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.models.discovery.discovered_job import DiscoveredJob
from app.repositories.discovery import discovery_duplicate_repository
from app.services.discovery import discovery_inbox_service, discovery_promote_service
from tests import audited_write_seeds as seeds

NOW = datetime.now(timezone.utc)

_WRITES: dict[str, Callable[[uuid.UUID, uuid.UUID], Awaitable[Any]]] = {
    "dismiss": lambda job_id, user_id: discovery_inbox_service.dismiss_discovered(job_id, user_id),
    "save": lambda job_id, user_id: discovery_inbox_service.save_discovered(job_id, user_id),
    "restore": lambda job_id, user_id: discovery_inbox_service.undo_dismiss_for_user(job_id, user_id),
    "apply": lambda job_id, user_id: discovery_promote_service.promote_discovered_job(user_id, job_id),
}


@pytest.mark.parametrize("write", _WRITES)
async def test_a_triage_write_waits_for_a_fetch_holding_the_user_s_postings(
    db: AsyncSession, db_engine: AsyncEngine, write: str,
) -> None:
    owner = await seeds.user(db)
    job = DiscoveredJob(
        user_id=owner.id, source="jsearch", source_external_id="j-1", title="Engineer", company_name="Nelnet",
        dismissed_at=NOW if write == "restore" else None,
    )
    db.add(job)
    await db.commit()

    sessions = async_sessionmaker(db_engine)
    async with sessions() as fetch, sessions() as observer:
        await discovery_duplicate_repository.lock_users_postings(fetch, owner.id)
        triage = asyncio.create_task(_WRITES[write](job.id, owner.id))
        await asyncio.wait_for(_until_an_advisory_lock_is_awaited(observer), timeout=5)
        assert not triage.done(), f"{write} didn't wait for the fetch's posting lock"
        await fetch.commit()
        assert await asyncio.wait_for(triage, timeout=5)


async def _until_an_advisory_lock_is_awaited(observer: AsyncSession) -> None:
    waiting = text("SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND NOT granted")
    while not (await observer.execute(waiting)).scalar_one():
        await observer.rollback()  # A fresh snapshot of pg_locks each time.
        await asyncio.sleep(0.01)
