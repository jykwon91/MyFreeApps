"""Data access for the operator-seeded marker."""
from platform_shared.db.advisory_lock import lock_int, lock_scope
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.system.operator_seed import OperatorSeed

# Advisory-lock namespace and key of the one operator seed per deployment.
_LOCK_NAMESPACE = lock_int(b"mql.operator_seed")
_LOCK_KEY = 0


async def lock_seed(db: AsyncSession) -> None:
    """Wait for, then hold until commit, the seed lock.

    Workers boot together; without it two of them both see no operator and no marker, and both insert.
    """
    await lock_scope(db, _LOCK_NAMESPACE, _LOCK_KEY)


async def is_seeded(db: AsyncSession) -> bool:
    result = await db.execute(select(OperatorSeed.id).limit(1))
    return result.scalar_one_or_none() is not None


async def mark_seeded(db: AsyncSession) -> None:
    """Record the seed; a deployment that already holds the marker keeps its one row."""
    if not await is_seeded(db):
        db.add(OperatorSeed())
        await db.flush()
