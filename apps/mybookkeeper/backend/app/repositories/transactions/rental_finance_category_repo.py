"""Per-category reads for the tax checks, over counted rental-finance rows only (no personal spending, no transfers)."""
import uuid
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transactions.transaction import Transaction
from app.repositories.transactions.counted_filters import rental_finance_filters
from app.repositories.transactions.property_allocation import ALLOCATED_PROPERTY_ID, allocated


async def sum_counted_by_category(
    db: AsyncSession,
    organization_id: uuid.UUID,
    tax_year: int,
    category: str,
) -> Decimal:
    """Sum the rows ``count_by_category`` counts: counted rental-finance transactions, tax-relevant or not."""
    stmt = (
        select(func.sum(Transaction.amount))
        .where(
            *rental_finance_filters(organization_id),
            Transaction.tax_year == tax_year,
            Transaction.category == category,
        )
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none() or Decimal("0")


async def count_by_category(
    db: AsyncSession,
    organization_id: uuid.UUID,
    tax_year: int,
    category: str,
) -> int:
    """Count counted rental-finance transactions (no personal spending) for a category and tax year."""
    stmt = (
        select(func.count())
        .select_from(Transaction)
        .where(
            *rental_finance_filters(organization_id),
            Transaction.tax_year == tax_year,
            Transaction.category == category,
        )
    )
    result = await db.execute(stmt)
    return result.scalar_one()


async def distinct_vendors_by_category(
    db: AsyncSession,
    organization_id: uuid.UUID,
    tax_year: int,
    category: str,
) -> list[str]:
    """Return distinct non-null vendors on counted rental-finance rows for a category and tax year."""
    stmt = (
        select(Transaction.vendor)
        .where(
            *rental_finance_filters(organization_id),
            Transaction.tax_year == tax_year,
            Transaction.category == category,
            Transaction.vendor.isnot(None),
        )
        .group_by(Transaction.vendor)
    )
    result = await db.execute(stmt)
    return [row[0] for row in result.all()]


async def distinct_property_ids_by_category(
    db: AsyncSession,
    organization_id: uuid.UUID,
    tax_year: int,
    category: str,
) -> list[uuid.UUID]:
    """Return distinct non-null property_ids (a split's included) for a given category and tax year.

    Personal rows and transfers are left out.
    """
    stmt = (
        allocated(select(ALLOCATED_PROPERTY_ID).select_from(Transaction))
        .where(
            *rental_finance_filters(organization_id),
            Transaction.tax_year == tax_year,
            Transaction.category == category,
            ALLOCATED_PROPERTY_ID.isnot(None),
        )
        .group_by(ALLOCATED_PROPERTY_ID)
    )
    result = await db.execute(stmt)
    return [row[0] for row in result.all()]


async def property_ids_with_transactions(
    db: AsyncSession, organization_id: uuid.UUID, tax_year: int,
) -> set[uuid.UUID]:
    """Properties (a split's included) with a counted rental-finance transaction in the tax year."""
    stmt = (
        allocated(select(ALLOCATED_PROPERTY_ID).select_from(Transaction))
        .where(
            *rental_finance_filters(organization_id),
            Transaction.tax_year == tax_year,
            ALLOCATED_PROPERTY_ID.isnot(None),
        )
        .distinct()
    )
    result = await db.execute(stmt)
    return set(result.scalars().all())
