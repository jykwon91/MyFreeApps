"""Data access for places. Every read and write is scoped to one user."""
import uuid
from collections.abc import Mapping, Sequence

from sqlalchemy import delete, select, tuple_, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.page_cursor import PageCursor
from app.models.food_log.place import Place
from app.repositories.food_log.idempotent_insert import insert_or_get


async def insert_idempotent(db: AsyncSession, values: Mapping[str, object]) -> tuple[Place, bool]:
    """Insert the place unless the user already has it; returns the place and whether this call created it.

    "Already has it" is either of the two unique keys: the same ``client_id`` (a retried write), or the
    same OpenStreetMap element under another ``client_id`` (the same restaurant found on two phones). A
    replay returns the first place unchanged, whatever fields it carries.
    """
    user_id, provider_ref = values["user_id"], values["provider_ref"]

    async def find() -> Place | None:
        by_client = select(Place).where(Place.user_id == user_id, Place.client_id == values["client_id"])
        place = (await db.execute(by_client.execution_options(populate_existing=True))).scalar_one_or_none()
        if place is not None or provider_ref is None:
            return place
        by_ref = select(Place).where(
            Place.user_id == user_id, Place.provider == values["provider"], Place.provider_ref == provider_ref,
        )
        return (await db.execute(by_ref.execution_options(populate_existing=True))).scalar_one_or_none()

    return await insert_or_get(db, Place, values, find=find)


async def get_for_user(
    db: AsyncSession, user_id: uuid.UUID, place_id: uuid.UUID, *, lock_key_share: bool = False,
) -> Place | None:
    """The user's place. ``lock_key_share`` also takes a ``FOR KEY SHARE`` lock held to the end of the transaction.

    The lock is what a visit insert would take on the place anyway (its foreign key), taken first: it waits for
    a merge or delete that holds the row, and then finds the row gone, instead of inserting a visit that the
    merge's delete would cascade away.
    """
    stmt = select(Place).where(Place.id == place_id, Place.user_id == user_id)
    if lock_key_share:
        stmt = stmt.with_for_update(key_share=True)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def lock_for_update(db: AsyncSession, user_id: uuid.UUID, place_ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, Place]:
    """The user's places among ``place_ids``, locked ``FOR UPDATE`` in id order (the same order for every caller, so two merges can't deadlock)."""
    stmt = select(Place).where(Place.user_id == user_id, Place.id.in_(place_ids)).order_by(Place.id).with_for_update()
    result = await db.execute(stmt.execution_options(populate_existing=True))
    return {place.id: place for place in result.scalars().all()}


async def list_page(
    db: AsyncSession, user_id: uuid.UUID, *, list_state: str | None, cursor: PageCursor | None, limit: int,
) -> list[Place]:
    """Up to ``limit`` places, newest first, after ``cursor`` when given."""
    stmt = select(Place).where(Place.user_id == user_id)
    if list_state is not None:
        stmt = stmt.where(Place.list_state == list_state)
    if cursor is not None:
        stmt = stmt.where(tuple_(Place.created_at, Place.id) < tuple_(cursor.moment, cursor.id))
    result = await db.execute(stmt.order_by(Place.created_at.desc(), Place.id.desc()).limit(limit))
    return list(result.scalars().all())


async def names_for_user(db: AsyncSession, user_id: uuid.UUID, place_ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, str]:
    """The names of the user's places among ``place_ids``."""
    result = await db.execute(select(Place.id, Place.name).where(Place.user_id == user_id, Place.id.in_(place_ids)))
    return {place_id: name for place_id, name in result.all()}


async def list_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[Place]:
    """Every place of the user, for the export."""
    result = await db.execute(select(Place).where(Place.user_id == user_id).order_by(Place.created_at, Place.id))
    return list(result.scalars().all())


async def save(db: AsyncSession, place: Place) -> Place:
    """Flush changes to ``place`` and reload it (``updated_at`` included)."""
    await db.flush()
    await db.refresh(place)
    return place


async def set_list_state(db: AsyncSession, user_id: uuid.UUID, place_id: uuid.UUID, list_state: str) -> None:
    await db.execute(
        update(Place).where(Place.id == place_id, Place.user_id == user_id).values(list_state=list_state),
    )


async def delete_for_user(db: AsyncSession, user_id: uuid.UUID, place_id: uuid.UUID) -> None:
    await db.execute(delete(Place).where(Place.id == place_id, Place.user_id == user_id))
