"""Data access for the single-user operator-seeded marker (``OperatorSeed``)."""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.db.advisory_lock import lock_int, lock_scope
from platform_shared.db.models.operator_seed import OperatorSeed

# There is one operator seed per deployment, so one key in the app's namespace.
LOCK_KEY = 0


def lock_namespace(app_key: str) -> int:
    """The advisory-lock namespace of ``app_key``'s seed.

    A deployed contract (see ``platform_shared.db.advisory_lock``): an app never changes its
    ``app_key``, or old and new workers booting side by side would not wait for each other.
    """
    return lock_int(f"{app_key}.operator_seed".encode())


async def lock_seed(db: AsyncSession, namespace: int) -> None:
    """Wait for, then hold until the transaction ends, the seed lock.

    Workers boot together; without it two of them both see no operator and no marker, and both insert.
    """
    await lock_scope(db, namespace, LOCK_KEY)


async def is_seeded(db: AsyncSession) -> bool:
    result = await db.execute(select(OperatorSeed.id).limit(1))
    return result.scalar_one_or_none() is not None


async def mark_seeded(db: AsyncSession) -> None:
    """Record the seed; a deployment that already holds the marker keeps its one row."""
    if not await is_seeded(db):
        db.add(OperatorSeed())
        await db.flush()
