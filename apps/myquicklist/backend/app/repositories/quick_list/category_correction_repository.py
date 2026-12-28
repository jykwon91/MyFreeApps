"""Data access for the owner's corrections. Every read is scoped to one user."""
import uuid

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.quick_list.category_correction import CategoryCorrection
from app.models.quick_list.quick_list import QuickList


async def replace_for_entry(db: AsyncSession, correction: CategoryCorrection) -> None:
    """Store ``correction`` as its entry's one correction, dropping the entry's earlier move."""
    await db.execute(
        delete(CategoryCorrection).where(
            CategoryCorrection.user_id == correction.user_id,
            CategoryCorrection.entry_id == correction.entry_id,
        )
    )
    db.add(correction)
    await db.flush()


async def recent_with_lists(
    db: AsyncSession, user_id: uuid.UUID, limit: int,
) -> list[tuple[CategoryCorrection, QuickList]]:
    """The newest ``limit`` corrections with the list each one chose."""
    result = await db.execute(
        select(CategoryCorrection, QuickList)
        .join(QuickList, QuickList.id == CategoryCorrection.list_id)
        .where(CategoryCorrection.user_id == user_id, QuickList.user_id == user_id)
        .order_by(CategoryCorrection.created_at.desc(), CategoryCorrection.id.desc())
        .limit(limit)
    )
    return [(row[0], row[1]) for row in result.all()]


async def list_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[CategoryCorrection]:
    result = await db.execute(
        select(CategoryCorrection)
        .where(CategoryCorrection.user_id == user_id)
        .order_by(CategoryCorrection.created_at)
    )
    return list(result.scalars().all())
