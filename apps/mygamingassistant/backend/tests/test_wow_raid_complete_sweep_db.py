"""The completion sweep with real commits on separate connections: row locks, parallel workers, Discord failures, the cap.

Every timestamp is in 2001 and each test deletes its own guild, so no real row is ever due or left behind.
"""
from __future__ import annotations

import asyncio
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import timedelta

import pytest
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.core.config import settings
from app.models.wow.wow_raid_event import WowRaidEvent
from app.models.wow.wow_raid_guild import WowRaidGuild
from app.repositories.wow import wow_raid_event_repo, wow_raid_sweep_repo
from app.services.discord import raid_publisher
from app.services.wow import raid_sweeps
from app.services.wow.raid_deadline import COMPLETE_AFTER, FINISHED_HINT
from app.services.wow.raid_notification_worker import process_due_notifications

from discord_raid_harness import CHANNEL, FakeDiscord
from test_wow_raid_sweeps_db import _NOW, _raid


@pytest.fixture(autouse=True)
def _discord_on(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "discord_enabled", True)


def _scope_for(engine: AsyncEngine):
    maker = async_sessionmaker(engine, expire_on_commit=False)

    @asynccontextmanager
    async def scope() -> AsyncIterator[AsyncSession]:
        async with maker() as session:
            async with session.begin():
                yield session

    return scope


async def _seed(scope, gid: str, n: int) -> list[uuid.UUID]:
    ids = []
    async with scope() as db:
        for i in range(n):
            e = await _raid(db, starts_at=_NOW - timedelta(hours=7, minutes=i), guild_discord_id=gid, message_id=f"90{i:02d}")
            await wow_raid_event_repo.set_start_applied(db, e, _NOW - timedelta(hours=7))
            ids.append(e.id)
    return ids


async def _cleanup(scope, gid: str) -> None:
    async with scope() as db:
        await db.execute(delete(WowRaidGuild).where(WowRaidGuild.discord_guild_id == gid))


async def test_skip_locked_second_worker_takes_the_next_raid_without_waiting(db_engine: AsyncEngine) -> None:
    scope = _scope_for(db_engine)
    gid = f"rv-{uuid.uuid4().hex[:12]}"
    try:
        ids = await _seed(scope, gid, 2)
        oldest, newer = ids[1], ids[0]  # i=1 starts a minute earlier
        async with scope() as a:
            held = await wow_raid_sweep_repo.lock_complete_due(a, started_before=_NOW - COMPLETE_AFTER)
            assert held is not None and held.id == oldest
            async with scope() as b:
                other = await asyncio.wait_for(
                    wow_raid_sweep_repo.lock_complete_due(b, started_before=_NOW - COMPLETE_AFTER), timeout=3
                )
                assert other is not None and other.id == newer
                async with scope() as c:
                    none = await asyncio.wait_for(
                        wow_raid_sweep_repo.lock_complete_due(c, started_before=_NOW - COMPLETE_AFTER), timeout=3
                    )
                    # Every due row of ours is held; a third worker sees none of them.
                    assert none is None or none.id not in ids
    finally:
        await _cleanup(scope, gid)


async def test_two_workers_complete_and_render_each_raid_exactly_once(
    db_engine: AsyncEngine, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch
) -> None:
    scope = _scope_for(db_engine)
    monkeypatch.setattr(raid_publisher, "unit_of_work", scope)
    real_mark = wow_raid_event_repo.mark_completed

    async def slow_mark(db, event):  # hold the row lock across a yield so the workers overlap
        await asyncio.sleep(0.05)
        return await real_mark(db, event)

    monkeypatch.setattr(wow_raid_event_repo, "mark_completed", slow_mark)
    gid = f"rv-{uuid.uuid4().hex[:12]}"
    try:
        ids = await _seed(scope, gid, 6)
        results = await asyncio.gather(
            process_due_notifications(now=_NOW, session_scope=scope),
            process_due_notifications(now=_NOW, session_scope=scope),
        )
        assert sum(r.completed_events for r in results) == 6
        assert all(r.completed_events > 0 for r in results), [r.completed_events for r in results]
        paths = sorted(c.path for c in fake_discord.public_edits())
        assert paths == sorted(f"/channels/{CHANNEL}/messages/90{i:02d}" for i in range(6))
        for c in fake_discord.public_edits():
            assert c.body["embeds"][0]["footer"]["text"].endswith(FINISHED_HINT)
        async with scope() as db:
            statuses = (await db.execute(select(WowRaidEvent.status).where(WowRaidEvent.id.in_(ids)))).scalars().all()
        assert set(statuses) == {"completed"}
        fake_discord.clear()
        again = await process_due_notifications(now=_NOW, session_scope=scope)
        assert again.completed_events == 0 and fake_discord.public_edits() == []
    finally:
        await _cleanup(scope, gid)


async def test_one_raid_whose_edit_discord_refuses_does_not_block_the_others(
    db_engine: AsyncEngine, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch
) -> None:
    scope = _scope_for(db_engine)
    monkeypatch.setattr(raid_publisher, "unit_of_work", scope)
    gid = f"rv-{uuid.uuid4().hex[:12]}"
    try:
        ids = await _seed(scope, gid, 3)
        # The oldest raid (i=2, message 9002) is taken first; Discord refuses its edit.
        fake_discord.fail("PATCH", f"/channels/{CHANNEL}/messages/9002", 500, 0)
        stats = await process_due_notifications(now=_NOW, session_scope=scope)
        assert stats.completed_events == 3
        async with scope() as db:
            statuses = (await db.execute(select(WowRaidEvent.status).where(WowRaidEvent.id.in_(ids)))).scalars().all()
        assert set(statuses) == {"completed"}
    finally:
        await _cleanup(scope, gid)


async def test_sweep_cap_leaves_the_rest_scheduled_oldest_first(
    db_engine: AsyncEngine, fake_discord: FakeDiscord, monkeypatch: pytest.MonkeyPatch
) -> None:
    scope = _scope_for(db_engine)
    monkeypatch.setattr(raid_publisher, "unit_of_work", scope)
    monkeypatch.setattr(raid_sweeps, "SWEEP_CAP", 2)
    gid = f"rv-{uuid.uuid4().hex[:12]}"
    try:
        ids = await _seed(scope, gid, 3)  # ids[2] oldest, ids[0] newest
        stats = await process_due_notifications(now=_NOW, session_scope=scope)
        assert stats.completed_events == 2
        async with scope() as db:
            rows = dict((await db.execute(select(WowRaidEvent.id, WowRaidEvent.status).where(WowRaidEvent.id.in_(ids)))).all())
        assert rows[ids[0]] == "scheduled" and rows[ids[1]] == rows[ids[2]] == "completed"
    finally:
        await _cleanup(scope, gid)
