"""The transactions filed under a property, as a whole row or as a share of a split."""
import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transactions.transaction import Transaction
from app.repositories.transactions.property_allocation import on_any_property


async def count_for_property(
    db: AsyncSession, organization_id: uuid.UUID, property_id: uuid.UUID,
) -> int:
    """Transactions not deleted that belong, in whole or in part, to the property.

    Every status counts: one still waiting for review is on the tax forms once approved.
    """
    result = await db.execute(
        select(func.count(Transaction.id)).where(
            Transaction.organization_id == organization_id,
            Transaction.deleted_at.is_(None),
            on_any_property([property_id]),
        )
    )
    return result.scalar_one()
