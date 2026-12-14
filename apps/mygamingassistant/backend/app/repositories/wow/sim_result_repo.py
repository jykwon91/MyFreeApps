"""WowSimResult repository. The caller owns the transaction; these only flush."""
from __future__ import annotations

import uuid
from collections.abc import Collection

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.wow.sim_result import WowSimResult


async def for_baselines(db: AsyncSession, baseline_ids: Collection[uuid.UUID]) -> list[WowSimResult]:
    if not baseline_ids:
        return []
    result = await db.execute(select(WowSimResult).where(WowSimResult.baseline_id.in_(baseline_ids)))
    return list(result.scalars().all())


def add(db: AsyncSession, row: WowSimResult) -> None:
    db.add(row)


async def delete_ids(db: AsyncSession, ids: Collection[uuid.UUID]) -> None:
    if ids:
        await db.execute(delete(WowSimResult).where(WowSimResult.id.in_(ids)))
