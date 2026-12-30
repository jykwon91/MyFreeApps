"""The LinkedIn import lock keeps the key it had before it moved onto ``platform_shared``.

Old and new code run side by side during a rolling deploy, so a changed key would let two
imports for one user race. These use real Postgres sessions: the key held is compared with
the original ``hashtextextended('linkedin_connections:<user_id>', 0)`` computation, and two
sessions are shown to exclude each other.
"""
from __future__ import annotations

import uuid

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.repositories.people import linkedin_connection_repository

_USER_IDS = [uuid.UUID(int=0), uuid.UUID(int=7), uuid.UUID("12345678-1234-5678-1234-567812345678")]

# The advisory locks this backend session holds, as the one bigint ``hashtextextended`` returns.
_HELD_KEYS_SQL = (
    "SELECT ((classid::bigint << 32) | objid::bigint) FROM pg_locks "
    "WHERE locktype = 'advisory' AND granted AND pid = pg_backend_pid()"
)
_OLD_KEY_SQL = "SELECT hashtextextended(:scope, 0)"
_TRY_OLD_KEY_SQL = "SELECT pg_try_advisory_xact_lock(hashtextextended(:scope, 0))"


def _sessions(db_engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(db_engine, expire_on_commit=False)


@pytest.mark.parametrize("user_id", _USER_IDS)
async def test_the_held_key_is_the_original_hashtextextended_of_the_scope(
    db_engine: AsyncEngine, user_id: uuid.UUID,
) -> None:
    async with _sessions(db_engine)() as session:
        await linkedin_connection_repository.lock_for_user(session, user_id)
        held = (await session.execute(text(_HELD_KEYS_SQL))).scalars().all()
        expected = (await session.execute(text(_OLD_KEY_SQL), {"scope": f"linkedin_connections:{user_id}"})).scalar_one()
        await session.rollback()
    assert held == [expected]


async def test_a_session_using_the_original_expression_is_excluded_and_other_users_are_not(
    db_engine: AsyncEngine,
) -> None:
    sessions = _sessions(db_engine)
    user_id, other_id = _USER_IDS[1], _USER_IDS[2]
    async with sessions() as holder, sessions() as rival:
        await linkedin_connection_repository.lock_for_user(holder, user_id)
        same = await rival.execute(text(_TRY_OLD_KEY_SQL), {"scope": f"linkedin_connections:{user_id}"})
        other = await rival.execute(text(_TRY_OLD_KEY_SQL), {"scope": f"linkedin_connections:{other_id}"})
        assert same.scalar_one() is False
        assert other.scalar_one() is True
        await rival.rollback()
        await holder.rollback()


async def test_two_sessions_serialize_on_the_lock_until_the_holder_ends_its_transaction(
    db_engine: AsyncEngine,
) -> None:
    sessions = _sessions(db_engine)
    user_id = _USER_IDS[1]
    async with sessions() as holder, sessions() as waiter:
        await linkedin_connection_repository.lock_for_user(holder, user_id)
        await waiter.execute(text("SET LOCAL lock_timeout = '200ms'"))
        with pytest.raises(DBAPIError, match="lock timeout"):
            await linkedin_connection_repository.lock_for_user(waiter, user_id)
        await waiter.rollback()

        await holder.commit()
        await linkedin_connection_repository.lock_for_user(waiter, user_id)
        await waiter.rollback()
