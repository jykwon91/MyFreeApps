"""Data access for lists. Every read is scoped to one user."""
import uuid
from typing import Any

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.db.violated_constraint import violated_constraint_name

from app.core.list_name_taken_error import ListNameTakenError
from app.models.quick_list.entry import Entry
from app.models.quick_list.quick_list import QuickList

_NAME_INDEX = "uq_quick_list_user_name"


async def get_system_list(db: AsyncSession, user_id: uuid.UUID) -> QuickList | None:
    result = await db.execute(
        select(QuickList).where(QuickList.user_id == user_id, QuickList.is_system.is_(True))
    )
    return result.scalar_one_or_none()


async def ensure_seeded(db: AsyncSession, user_id: uuid.UUID, starter_rows: list[dict[str, Any]]) -> QuickList:
    """The user's Unsorted list, inserting ``starter_rows`` first if they have none yet.

    Idempotent: Unsorted can't be deleted, so once it exists nothing is inserted again,
    and two first requests racing to seed let the unique indexes pick one winner.
    """
    unsorted = await get_system_list(db, user_id)
    if unsorted is not None:
        return unsorted
    await db.execute(insert(QuickList).values(starter_rows).on_conflict_do_nothing())
    seeded = await get_system_list(db, user_id)
    if seeded is None:
        raise RuntimeError("Seeding the starter lists left the user without an Unsorted list")
    return seeded


async def count_for_user(db: AsyncSession, user_id: uuid.UUID) -> int:
    result = await db.execute(select(func.count()).select_from(QuickList).where(QuickList.user_id == user_id))
    return int(result.scalar_one())


async def list_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[QuickList]:
    result = await db.execute(
        select(QuickList)
        .where(QuickList.user_id == user_id)
        .order_by(QuickList.sort_order, func.lower(QuickList.name))
    )
    return list(result.scalars().all())


def _open_count() -> ColumnElement[int]:
    return func.count(Entry.id).filter(Entry.done.is_(False))


async def list_with_open_counts(db: AsyncSession, user_id: uuid.UUID) -> list[tuple[QuickList, int]]:
    """The user's lists in display order, each with how many of its entries aren't done. One query."""
    result = await db.execute(
        select(QuickList, _open_count())
        .outerjoin(Entry, Entry.list_id == QuickList.id)
        .where(QuickList.user_id == user_id)
        .group_by(QuickList.id)
        .order_by(QuickList.sort_order, func.lower(QuickList.name))
    )
    return [(row, int(count)) for row, count in result.tuples().all()]


async def open_count(db: AsyncSession, user_id: uuid.UUID, list_id: uuid.UUID) -> int:
    result = await db.execute(
        select(_open_count()).where(Entry.user_id == user_id, Entry.list_id == list_id)
    )
    return int(result.scalar_one())


async def get_for_user(db: AsyncSession, user_id: uuid.UUID, list_id: uuid.UUID) -> QuickList | None:
    result = await db.execute(
        select(QuickList).where(QuickList.id == list_id, QuickList.user_id == user_id)
    )
    return result.scalar_one_or_none()


async def next_sort_order(db: AsyncSession, user_id: uuid.UUID) -> int:
    result = await db.execute(
        select(func.coalesce(func.max(QuickList.sort_order), -1)).where(QuickList.user_id == user_id)
    )
    return int(result.scalar_one()) + 1


async def save(db: AsyncSession, row: QuickList) -> QuickList:
    """Add (or flush changes to) ``row``; a duplicate name raises ``ListNameTakenError``."""
    db.add(row)
    try:
        async with db.begin_nested():
            await db.flush()
    except IntegrityError as exc:
        if violated_constraint_name(exc) == _NAME_INDEX:
            raise ListNameTakenError("A list with that name already exists") from exc
        raise
    await db.refresh(row)
    return row
