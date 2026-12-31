"""Data access for merged-away places. Every read and write is scoped to one user."""
import uuid

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.food_log.place import Place
from app.models.food_log.place_merge import PlaceMerge


async def add(db: AsyncSession, user_id: uuid.UUID, *, source: Place, into_place_id: uuid.UUID) -> None:
    """Remember that ``source`` was merged into ``into_place_id``: by id, by ``client_id`` and by its OSM element.

    If its OpenStreetMap element is already remembered (an earlier merged-away place had it), the element now
    resolves to ``into_place_id``: the latest merge wins.
    """
    statement = insert(PlaceMerge).values(
        user_id=user_id,
        from_place_id=source.id,
        from_client_id=source.client_id,
        from_provider=source.provider,
        from_provider_ref=source.provider_ref,
        into_place_id=into_place_id,
    )
    await db.execute(
        statement.on_conflict_do_update(
            index_elements=[PlaceMerge.user_id, PlaceMerge.from_provider, PlaceMerge.from_provider_ref],
            index_where=PlaceMerge.from_provider_ref.is_not(None),
            set_={"into_place_id": into_place_id, "updated_at": func.now()},
        ),
    )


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


async def find_by_provider_ref(
    db: AsyncSession, user_id: uuid.UUID, provider: str, provider_ref: str,
) -> PlaceMerge | None:
    result = await db.execute(
        select(PlaceMerge).where(
            PlaceMerge.user_id == user_id,
            PlaceMerge.from_provider == provider,
            PlaceMerge.from_provider_ref == provider_ref,
        ),
    )
    return result.scalar_one_or_none()


async def from_client_ids_into(db: AsyncSession, user_id: uuid.UUID, into_place_id: uuid.UUID) -> list[uuid.UUID]:
    """The ``client_id`` of every place merged into ``into_place_id``."""
    result = await db.execute(
        select(PlaceMerge.from_client_id).where(PlaceMerge.user_id == user_id, PlaceMerge.into_place_id == into_place_id),
    )
    return list(result.scalars().all())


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
