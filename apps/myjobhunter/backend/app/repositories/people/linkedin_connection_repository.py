"""Every query against ``linkedin_connections``. Each one filters by ``user_id``.

The table is left out of the audit log (``app.core.audit``), so an import is
written with bulk statements.
"""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import delete, func, insert, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.people.linkedin_connection import LinkedInConnection

_INSERT_BATCH = 1000


async def lock_for_user(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Held until the transaction ends, so two imports can't both add their rows."""
    key = func.hashtextextended(f"linkedin_connections:{user_id}", 0)
    await db.execute(select(func.pg_advisory_xact_lock(key)))


async def delete_all(db: AsyncSession, user_id: uuid.UUID) -> None:
    await db.execute(delete(LinkedInConnection).where(LinkedInConnection.user_id == user_id))


async def insert_all(db: AsyncSession, user_id: uuid.UUID, rows: list[dict[str, object]]) -> None:
    for start in range(0, len(rows), _INSERT_BATCH):
        batch = [{**row, "user_id": user_id} for row in rows[start:start + _INSERT_BATCH]]
        await db.execute(insert(LinkedInConnection), batch)


async def summary(db: AsyncSession, user_id: uuid.UUID) -> tuple[int, datetime | None]:
    result = await db.execute(
        select(func.count(), func.max(LinkedInConnection.imported_at))
        .where(LinkedInConnection.user_id == user_id),
    )
    count, imported_at = result.one()
    return count, imported_at


async def get_by_id(
    db: AsyncSession, connection_id: uuid.UUID, user_id: uuid.UUID,
) -> LinkedInConnection | None:
    result = await db.execute(
        select(LinkedInConnection)
        .where(LinkedInConnection.id == connection_id, LinkedInConnection.user_id == user_id),
    )
    return result.scalar_one_or_none()


async def list_at_company(db: AsyncSession, user_id: uuid.UUID, key: str) -> list[LinkedInConnection]:
    if not key:
        return []
    result = await db.execute(
        select(LinkedInConnection)
        .where(LinkedInConnection.user_id == user_id, LinkedInConnection.company_key == key)
        .order_by(LinkedInConnection.first_name, LinkedInConnection.last_name, LinkedInConnection.id),
    )
    return list(result.scalars().all())


async def count_by_company(db: AsyncSession, user_id: uuid.UUID, keys: set[str]) -> dict[str, int]:
    """How many connections the user has at each of ``keys``, in one query."""
    wanted = keys - {""}
    if not wanted:
        return {}
    result = await db.execute(
        select(LinkedInConnection.company_key, func.count())
        .where(LinkedInConnection.user_id == user_id, LinkedInConnection.company_key.in_(wanted))
        .group_by(LinkedInConnection.company_key),
    )
    return {key: count for key, count in result.all()}


async def list_matching(
    db: AsyncSession, user_id: uuid.UUID, *, slugs: set[str], keys_without_slug: set[str],
) -> list[LinkedInConnection]:
    """Connections with one of ``slugs``, or with no profile link at one of the companies."""
    wanted = []
    if slugs:
        wanted.append(LinkedInConnection.linkedin_slug.in_(slugs))
    if keys_without_slug - {""}:
        wanted.append(
            LinkedInConnection.linkedin_slug.is_(None)
            & LinkedInConnection.company_key.in_(keys_without_slug - {""}),
        )
    if not wanted:
        return []
    result = await db.execute(
        select(LinkedInConnection).where(LinkedInConnection.user_id == user_id, or_(*wanted)),
    )
    return list(result.scalars().all())
