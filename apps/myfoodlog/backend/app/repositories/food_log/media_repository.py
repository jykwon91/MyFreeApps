"""Data access for photos. Every read and write is scoped to one user, except the sweep's, which is app-wide."""
import uuid
from collections.abc import Mapping, Sequence
from datetime import datetime

from sqlalchemy import delete, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dish_not_found_error import DishNotFoundError
from app.core.media_status import MediaStatus
from app.core.visit_not_found_error import VisitNotFoundError
from app.models.food_log.visit import Visit
from app.models.food_log.visit_media import VisitMedia
from app.repositories.food_log.idempotent_insert import insert_or_get


async def insert_idempotent(db: AsyncSession, values: Mapping[str, object]) -> tuple[VisitMedia, bool]:
    """Insert the (pending) photo row unless the user already has one with this ``client_id``; returns it and whether it is new."""

    async def find() -> VisitMedia | None:
        query = select(VisitMedia).where(VisitMedia.user_id == values["user_id"], VisitMedia.client_id == values["client_id"])
        return (await db.execute(query.execution_options(populate_existing=True))).scalar_one_or_none()

    return await insert_or_get(
        db, VisitMedia, values, find=find, constraint="uq_visit_media_user_client_id",
        parent_missing={"fk_visit_media_visit_user": VisitNotFoundError, "fk_visit_media_dish_visit_user": DishNotFoundError},
    )


async def get_for_user(db: AsyncSession, user_id: uuid.UUID, media_id: uuid.UUID) -> VisitMedia | None:
    result = await db.execute(select(VisitMedia).where(VisitMedia.id == media_id, VisitMedia.user_id == user_id))
    return result.scalar_one_or_none()


async def find_by_client_id(db: AsyncSession, user_id: uuid.UUID, client_id: uuid.UUID) -> VisitMedia | None:
    result = await db.execute(select(VisitMedia).where(VisitMedia.user_id == user_id, VisitMedia.client_id == client_id))
    return result.scalar_one_or_none()


async def get_fresh_for_user(db: AsyncSession, user_id: uuid.UUID, media_id: uuid.UUID) -> VisitMedia | None:
    """Like ``get_for_user`` but reloaded from the database, for a row a bulk update changed."""
    result = await db.execute(
        select(VisitMedia)
        .where(VisitMedia.id == media_id, VisitMedia.user_id == user_id)
        .execution_options(populate_existing=True),
    )
    return result.scalar_one_or_none()


async def list_for_visit(db: AsyncSession, user_id: uuid.UUID, visit_id: uuid.UUID) -> list[VisitMedia]:
    result = await db.execute(
        select(VisitMedia)
        .where(VisitMedia.user_id == user_id, VisitMedia.visit_id == visit_id)
        .order_by(VisitMedia.created_at, VisitMedia.id),
    )
    return list(result.scalars().all())


async def list_for_visits(db: AsyncSession, user_id: uuid.UUID, visit_ids: Sequence[uuid.UUID]) -> list[VisitMedia]:
    """The photos of several visits in one query, oldest first."""
    result = await db.execute(
        select(VisitMedia)
        .where(VisitMedia.user_id == user_id, VisitMedia.visit_id.in_(visit_ids))
        .order_by(VisitMedia.created_at, VisitMedia.id),
    )
    return list(result.scalars().all())


async def list_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[VisitMedia]:
    """Every photo of the user, for the export."""
    result = await db.execute(
        select(VisitMedia).where(VisitMedia.user_id == user_id).order_by(VisitMedia.created_at, VisitMedia.id),
    )
    return list(result.scalars().all())


async def mark_ready(db: AsyncSession, user_id: uuid.UUID, media_id: uuid.UUID, *, size_bytes: int) -> None:
    await db.execute(
        update(VisitMedia)
        .where(VisitMedia.id == media_id, VisitMedia.user_id == user_id)
        .values(status=MediaStatus.READY.value, size_bytes=size_bytes),
    )


async def keys_for_visit(db: AsyncSession, user_id: uuid.UUID, visit_id: uuid.UUID) -> list[str]:
    rows = await list_for_visit(db, user_id, visit_id)
    return [key for row in rows for key in (row.storage_key, row.thumb_key)]


async def keys_for_place(db: AsyncSession, user_id: uuid.UUID, place_id: uuid.UUID) -> list[str]:
    """The stored keys of every photo of every visit of ``place_id``."""
    result = await db.execute(
        select(VisitMedia.storage_key, VisitMedia.thumb_key)
        .join(Visit, (Visit.id == VisitMedia.visit_id) & (Visit.user_id == VisitMedia.user_id))
        .where(VisitMedia.user_id == user_id, Visit.place_id == place_id),
    )
    return [key for pair in result.all() for key in pair]


async def keys_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[str]:
    """Every stored key of the user, pending rows included (a pending row may already have objects)."""
    result = await db.execute(
        select(VisitMedia.storage_key, VisitMedia.thumb_key).where(VisitMedia.user_id == user_id),
    )
    return [key for pair in result.all() for key in pair]


async def delete_for_user(db: AsyncSession, user_id: uuid.UUID, media_id: uuid.UUID) -> None:
    await db.execute(delete(VisitMedia).where(VisitMedia.id == media_id, VisitMedia.user_id == user_id))


async def list_stale_pending(db: AsyncSession, older_than: datetime) -> list[VisitMedia]:
    """Photos that never finished uploading, across all users (the nightly sweep)."""
    result = await db.execute(
        select(VisitMedia).where(
            VisitMedia.status == MediaStatus.PENDING.value, VisitMedia.created_at < older_than,
        ),
    )
    return list(result.scalars().all())


async def delete_by_ids(db: AsyncSession, media_ids: Sequence[uuid.UUID]) -> None:
    await db.execute(delete(VisitMedia).where(VisitMedia.id.in_(media_ids)))


async def known_keys(db: AsyncSession, keys: Sequence[str]) -> set[str]:
    """The subset of ``keys`` some photo row still names."""
    result = await db.execute(
        select(VisitMedia.storage_key, VisitMedia.thumb_key).where(
            or_(VisitMedia.storage_key.in_(keys), VisitMedia.thumb_key.in_(keys)),
        ),
    )
    return {key for pair in result.all() for key in pair}
