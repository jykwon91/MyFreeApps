"""A transaction-scoped Postgres advisory lock on one user's rows of one kind."""
from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession


async def lock_user_scope(db: AsyncSession, scope: str, user_id: uuid.UUID) -> None:
    """Wait for, then hold until the transaction ends, the lock on ``scope`` for ``user_id``.

    ``pg_advisory_xact_lock`` on a 64-bit hash of ``"<scope>:<user_id>"``; taking
    it again in the same transaction is a no-op.
    """
    key = func.hashtextextended(f"{scope}:{user_id}", 0)
    await db.execute(select(func.pg_advisory_xact_lock(key)))
