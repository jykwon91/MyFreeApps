"""Transcript retention: sessions idle past the window are hard-deleted with their turns.

The ``db`` fixture rolls back, and the purge runs against that same session
(``unit_of_work`` is patched to yield it), so nothing outlives a test.
"""
from __future__ import annotations

import asyncio
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import func, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.tutor.tutor_session import TutorSession
from app.models.tutor.tutor_turn import TutorTurn
from app.models.user.user import User
from app.services.tutor import retention_loop, retention_service

NOW = datetime(2026, 12, 20, 12, 0, tzinfo=timezone.utc)
RETENTION = timedelta(days=settings.ltutor_transcript_retention_days)


@pytest.fixture()
def purge_in_test_txn(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    @asynccontextmanager
    async def _uow() -> AsyncIterator[AsyncSession]:
        yield db

    monkeypatch.setattr(retention_service, "unit_of_work", _uow)


async def _user(db: AsyncSession) -> User:
    user = User(
        email=f"retention-{uuid.uuid4().hex[:8]}@example.com",
        hashed_password="x",
        is_active=True,
        is_superuser=False,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    return user


async def _session(db: AsyncSession, user: User, *, idle: timedelta, status: str = "ended") -> TutorSession:
    session = TutorSession(
        user_id=user.id, language_code="es", scenario_slug="cafe", level="beginner", status=status,
    )
    db.add(session)
    await db.flush()
    db.add(TutorTurn(
        session_id=session.id, user_id=user.id, seq=1, learner_text="Soy de Texas",
        reply_text="Qué bien", status="complete",
    ))
    await db.flush()
    # A bulk UPDATE sets the age: ``updated_at`` has an ORM ``onupdate`` that would reset it.
    await db.execute(update(TutorSession).where(TutorSession.id == session.id).values(updated_at=NOW - idle))
    return session


async def _count(db: AsyncSession, model: type, user: User) -> int:
    return int(await db.scalar(select(func.count()).select_from(model).where(model.user_id == user.id)) or 0)


class TestPurgeExpiredSessions:
    @pytest.mark.asyncio
    async def test_deletes_expired_sessions_and_their_turns_for_real(
        self, db: AsyncSession, purge_in_test_txn,
    ) -> None:
        user = await _user(db)
        old = await _session(db, user, idle=RETENTION + timedelta(days=1))
        abandoned = await _session(db, user, idle=RETENTION + timedelta(hours=1), status="active")

        deleted = await retention_service.purge_expired_sessions(NOW)

        assert deleted == 2
        remaining = await db.execute(
            text("SELECT count(*) FROM tutor_session WHERE id = ANY(:ids)"), {"ids": [old.id, abandoned.id]},
        )
        assert remaining.scalar_one() == 0
        assert await _count(db, TutorTurn, user) == 0
        # The transcript is gone from the table, not just hidden from the API.
        assert (await db.execute(text("SELECT count(*) FROM tutor_turn WHERE user_id = :u"), {"u": user.id})).scalar_one() == 0

    @pytest.mark.asyncio
    async def test_keeps_sessions_inside_the_window(self, db: AsyncSession, purge_in_test_txn) -> None:
        user = await _user(db)
        await _session(db, user, idle=RETENTION - timedelta(days=1))
        await _session(db, user, idle=timedelta(0), status="active")

        assert await retention_service.purge_expired_sessions(NOW) == 0
        assert await _count(db, TutorSession, user) == 2
        assert await _count(db, TutorTurn, user) == 2

    @pytest.mark.asyncio
    async def test_purges_in_batches_until_none_are_left(
        self, db: AsyncSession, purge_in_test_txn, monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        monkeypatch.setattr(retention_service, "PURGE_BATCH_SIZE", 2)
        user = await _user(db)
        for _ in range(5):
            await _session(db, user, idle=RETENTION + timedelta(days=2))
        keep = await _session(db, user, idle=timedelta(days=1))

        assert await retention_service.purge_expired_sessions(NOW) == 5
        left = (await db.execute(select(TutorSession.id).where(TutorSession.user_id == user.id))).scalars().all()
        assert left == [keep.id]

    @pytest.mark.asyncio
    async def test_only_the_expired_users_data_goes(self, db: AsyncSession, purge_in_test_txn) -> None:
        stale_owner = await _user(db)
        active_owner = await _user(db)
        await _session(db, stale_owner, idle=RETENTION + timedelta(days=30))
        await _session(db, active_owner, idle=timedelta(days=2))

        await retention_service.purge_expired_sessions(NOW)

        assert await _count(db, TutorSession, stale_owner) == 0
        assert await _count(db, TutorSession, active_owner) == 1
        assert await _count(db, TutorTurn, active_owner) == 1


class TestPurgeIndex:
    @pytest.mark.asyncio
    async def test_migrated_schema_indexes_the_purge_order(self, db: AsyncSession) -> None:
        """CI runs ``alembic upgrade head`` first, so this reads what migration 0011 built."""
        definition = (
            await db.execute(
                text("SELECT indexdef FROM pg_indexes WHERE indexname = 'ix_tutor_session_updated_at_id'"),
            )
        ).scalar_one()
        assert "(updated_at, id)" in definition


class TestPurgeNow:
    @pytest.mark.asyncio
    async def test_refuses_a_naive_now(self) -> None:
        with pytest.raises(ValueError, match="timezone-aware"):
            await retention_service.purge_expired_sessions(datetime(2026, 12, 20, 12, 0))

    @pytest.mark.asyncio
    async def test_default_now_is_timezone_aware(self, monkeypatch: pytest.MonkeyPatch) -> None:
        seen: list[datetime] = []

        async def delete_idle_since(db, cutoff, batch_size) -> int:
            seen.append(cutoff)
            return 0

        monkeypatch.setattr(retention_service.tutor_session_repository, "delete_idle_since", delete_idle_since)
        monkeypatch.setattr(retention_service, "unit_of_work", _noop_uow)

        await retention_service.purge_expired_sessions()

        assert seen[0].tzinfo is not None


@asynccontextmanager
async def _noop_uow() -> AsyncIterator[None]:
    yield None


class TestRetentionLoop:
    @pytest.mark.asyncio
    async def test_runs_at_start_and_survives_a_failed_pass(self, monkeypatch: pytest.MonkeyPatch) -> None:
        calls: list[int] = []
        second_pass = asyncio.Event()

        async def flaky_purge() -> int:
            calls.append(len(calls))
            if len(calls) == 1:
                raise ConnectionError("database restarting")
            second_pass.set()
            return 0

        monkeypatch.setattr(retention_loop, "purge_expired_sessions", flaky_purge)
        # A zero-length sleep yields to the event loop, so the second pass follows the failed first at once.
        monkeypatch.setattr(settings, "ltutor_retention_purge_interval_seconds", 0)

        retention_loop.start_retention_loop()
        try:
            await asyncio.wait_for(second_pass.wait(), timeout=5)
        finally:
            await retention_loop.stop_retention_loop()

        assert calls[:2] == [0, 1]

    @pytest.mark.asyncio
    async def test_stop_without_start_is_a_no_op(self) -> None:
        await retention_loop.stop_retention_loop()
