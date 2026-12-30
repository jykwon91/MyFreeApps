"""Data access for the operator-seeded marker."""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.system.operator_seed import OperatorSeed


async def is_seeded(db: AsyncSession) -> bool:
    result = await db.execute(select(OperatorSeed.id).limit(1))
    return result.scalar_one_or_none() is not None


async def mark_seeded(db: AsyncSession) -> None:
    """Record the seed; a deployment that already holds the marker keeps its one row."""
    if not await is_seeded(db):
        db.add(OperatorSeed())
        await db.flush()
