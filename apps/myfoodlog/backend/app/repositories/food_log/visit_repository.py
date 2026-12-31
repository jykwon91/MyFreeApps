"""Data access for visits. Every read and write is scoped to one user."""
import uuid
from collections.abc import Mapping

from sqlalchemy import delete, select, tuple_, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.page_cursor import PageCursor
from app.core.place_not_found_error import PlaceNotFoundError
from app.models.food_log.visit import Visit
from app.repositories.food_log.idempotent_insert import insert_or_get


async def insert_idempotent(db: AsyncSession, values: Mapping[str, object]) -> tuple[Visit, bool]:
    """Insert the visit unless the user already has one with this ``client_id``; returns it and whether it is new."""

    async def find() -> Visit | None:
        query = select(Visit).where(Visit.user_id == values["user_id"], Visit.client_id == values["client_id"])
        return (await db.execute(query.execution_options(populate_existing=True))).scalar_one_or_none()

    return await insert_or_get(
        db, Visit, values, find=find, constraint="uq_visit_user_client_id",
        parent_missing={"fk_visit_place_user": PlaceNotFoundError},
    )


async def get_for_user(db: AsyncSession, user_id: uuid.UUID, visit_id: uuid.UUID) -> Visit | None:
    result = await db.execute(select(Visit).where(Visit.id == visit_id, Visit.user_id == user_id))
    return result.scalar_one_or_none()


async def list_page(
    db: AsyncSession, user_id: uuid.UUID, *, place_id: uuid.UUID | None, cursor: PageCursor | None, limit: int,
) -> list[Visit]:
    """Up to ``limit`` visits, newest first, after ``cursor`` when given."""
    stmt = select(Visit).where(Visit.user_id == user_id)
    if place_id is not None:
        stmt = stmt.where(Visit.place_id == place_id)
    if cursor is not None:
        stmt = stmt.where(tuple_(Visit.visited_at, Visit.id) < tuple_(cursor.moment, cursor.id))
    result = await db.execute(stmt.order_by(Visit.visited_at.desc(), Visit.id.desc()).limit(limit))
    return list(result.scalars().all())


async def list_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[Visit]:
    """Every visit of the user, for the export."""
    result = await db.execute(select(Visit).where(Visit.user_id == user_id).order_by(Visit.visited_at, Visit.id))
    return list(result.scalars().all())


async def move_to_place(db: AsyncSession, user_id: uuid.UUID, *, from_place: uuid.UUID, to_place: uuid.UUID) -> None:
    await db.execute(
        update(Visit).where(Visit.user_id == user_id, Visit.place_id == from_place).values(place_id=to_place),
    )


async def save(db: AsyncSession, visit: Visit) -> Visit:
    """Flush changes to ``visit`` and reload it (``updated_at`` and the generated search column included)."""
    await db.flush()
    await db.refresh(visit)
    return visit


async def delete_for_user(db: AsyncSession, user_id: uuid.UUID, visit_id: uuid.UUID) -> None:
    await db.execute(delete(Visit).where(Visit.id == visit_id, Visit.user_id == user_id))
