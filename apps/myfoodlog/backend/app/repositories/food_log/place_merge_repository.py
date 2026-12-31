"""Data access for merged-away places. Every read and write is scoped to one user."""
import uuid

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.food_log.place_merge import PlaceMerge


async def add(
    db: AsyncSession, user_id: uuid.UUID, *, from_place_id: uuid.UUID, from_client_id: uuid.UUID, into_place_id: uuid.UUID,
) -> PlaceMerge:
    merge = PlaceMerge(
        user_id=user_id, from_place_id=from_place_id, from_client_id=from_client_id, into_place_id=into_place_id,
    )
    db.add(merge)
    await db.flush()
    return merge


async def find_by_place_id(db: AsyncSession, user_id: uuid.UUID, from_place_id: uuid.UUID) -> PlaceMerge | None:
    result = await db.execute(
        select(PlaceMerge).where(PlaceMerge.user_id == user_id, PlaceMerge.from_place_id == from_place_id),
    )
    return result.scalar_one_or_none()


async def find_by_client_id(db: AsyncSession, user_id: uuid.UUID, from_client_id: uuid.UUID) -> PlaceMerge | None:
    result = await db.execute(
        select(PlaceMerge).where(PlaceMerge.user_id == user_id, PlaceMerge.from_client_id == from_client_id),
    )
    return result.scalar_one_or_none()


async def repoint(db: AsyncSession, user_id: uuid.UUID, *, from_place: uuid.UUID, to_place: uuid.UUID) -> None:
    """Make every merge that ended at ``from_place`` end at ``to_place``, so a chain of merges resolves in one hop."""
    await db.execute(
        update(PlaceMerge)
        .where(PlaceMerge.user_id == user_id, PlaceMerge.into_place_id == from_place)
        .values(into_place_id=to_place),
    )


async def list_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[PlaceMerge]:
    result = await db.execute(
        select(PlaceMerge).where(PlaceMerge.user_id == user_id).order_by(PlaceMerge.created_at, PlaceMerge.id),
    )
    return list(result.scalars().all())
