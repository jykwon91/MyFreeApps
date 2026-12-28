"""Data access for lists. Every read is scoped to one user."""
import uuid
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.db.violated_constraint import violated_constraint_name

from app.core.list_name_taken_error import ListNameTakenError
from app.models.quick_list.quick_list import QuickList

_NAME_INDEX = "uq_quick_list_user_name"


async def get_system_list(db: AsyncSession, user_id: uuid.UUID) -> QuickList | None:
    result = await db.execute(
        select(QuickList).where(QuickList.user_id == user_id, QuickList.is_system.is_(True))
    )
    return result.scalar_one_or_none()


async def insert_ignoring_existing(db: AsyncSession, rows: list[dict[str, Any]]) -> None:
    """Insert ``rows``, skipping any whose name (or system flag) the user already has.

    Two first requests racing to seed both get here; the unique indexes let one win.
    """
    await db.execute(insert(QuickList).values(rows).on_conflict_do_nothing())


async def list_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[QuickList]:
    result = await db.execute(
        select(QuickList)
        .where(QuickList.user_id == user_id)
        .order_by(QuickList.sort_order, func.lower(QuickList.name))
    )
    return list(result.scalars().all())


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
