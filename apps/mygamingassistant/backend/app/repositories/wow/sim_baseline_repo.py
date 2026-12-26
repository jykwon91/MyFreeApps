"""WowSimBaseline repository. The caller owns the transaction; these only flush."""
from __future__ import annotations

import uuid
from collections.abc import Collection

from platform_shared.db.advisory_lock import lock_int, lock_scope_hashed
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.wow.sim_baseline import WowSimBaseline

# Advisory-lock namespace (first int of the two-int form) for writing one guild's sim results.
_LOCK_NAMESPACE = lock_int(b"mga.wow_sim")


async def lock_guild(db: AsyncSession, guild_id: uuid.UUID) -> None:
    """Held until the transaction ends."""
    await lock_scope_hashed(db, _LOCK_NAMESPACE, str(guild_id))


async def for_guild(db: AsyncSession, guild_id: uuid.UUID) -> list[WowSimBaseline]:
    result = await db.execute(select(WowSimBaseline).where(WowSimBaseline.guild_id == guild_id))
    return list(result.scalars().all())


async def get_for_character(db: AsyncSession, character_id: uuid.UUID) -> WowSimBaseline | None:
    result = await db.execute(select(WowSimBaseline).where(WowSimBaseline.character_id == character_id))
    return result.scalar_one_or_none()


async def add(db: AsyncSession, baseline: WowSimBaseline) -> None:
    db.add(baseline)
    await db.flush()


async def delete_ids(db: AsyncSession, ids: Collection[uuid.UUID]) -> None:
    """Delete baselines; their results go with them (FK cascade)."""
    if ids:
        await db.execute(delete(WowSimBaseline).where(WowSimBaseline.id.in_(ids)))
