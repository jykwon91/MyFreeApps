"""Data access for the owner's corrections. Every read is scoped to one user."""
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.quick_list.category_correction import CategoryCorrection
from app.models.quick_list.entry import Entry
from app.models.quick_list.quick_list import QuickList


async def upsert_for_entry(db: AsyncSession, values: dict[str, Any]) -> None:
    """Make ``values`` the entry's one correction; a newer move replaces the older.

    An upsert, so two moves of one entry racing each other never collide on the
    unique ``entry_id``: the later write wins.
    """
    stmt = insert(CategoryCorrection).values(values)
    await db.execute(
        stmt.on_conflict_do_update(
            index_elements=[CategoryCorrection.entry_id],
            set_={
                "list_id": stmt.excluded.list_id,
                "updated_at": datetime.now(timezone.utc),
            },
        )
    )


async def recent_with_entries(
    db: AsyncSession, user_id: uuid.UUID, limit: int,
) -> list[tuple[CategoryCorrection, Entry, QuickList]]:
    """The newest ``limit`` corrections with their entry (for its current text) and chosen list."""
    result = await db.execute(
        select(CategoryCorrection, Entry, QuickList)
        .join(Entry, Entry.id == CategoryCorrection.entry_id)
        .join(QuickList, QuickList.id == CategoryCorrection.list_id)
        .where(
            CategoryCorrection.user_id == user_id,
            Entry.user_id == user_id,
            QuickList.user_id == user_id,
        )
        .order_by(CategoryCorrection.updated_at.desc(), CategoryCorrection.id.desc())
        .limit(limit)
    )
    return [(row[0], row[1], row[2]) for row in result.all()]


async def list_with_entries_for_user(
    db: AsyncSession, user_id: uuid.UUID,
) -> list[tuple[CategoryCorrection, Entry]]:
    result = await db.execute(
        select(CategoryCorrection, Entry)
        .join(Entry, Entry.id == CategoryCorrection.entry_id)
        .where(CategoryCorrection.user_id == user_id, Entry.user_id == user_id)
        .order_by(CategoryCorrection.created_at)
    )
    return [(row[0], row[1]) for row in result.all()]
