"""WowSimBaseline repository. The caller owns the transaction; these only flush."""
from __future__ import annotations

import uuid
import zlib
from collections.abc import Collection

from sqlalchemy import delete, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.wow.sim_baseline import WowSimBaseline

# Advisory-lock namespace (first int of the two-int form) for writing one guild's sim results.
_LOCK_NAMESPACE = zlib.crc32(b"mga.wow_sim") & 0x7FFFFFFF


async def lock_guild(db: AsyncSession, guild_id: uuid.UUID) -> None:
    """Held until the transaction ends."""
    await db.execute(
        text("SELECT pg_advisory_xact_lock(:namespace, hashtext(:guild))"),
        {"namespace": _LOCK_NAMESPACE, "guild": str(guild_id)},
    )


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
