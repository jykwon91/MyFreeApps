"""Repository for ``rent_kept_overpayments``: which payments keep their extra.

Writes go through the ORM (``add`` / ``delete`` on a loaded row) so the audit
listener records each choice and each reversal.
"""
from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.rent.rent_kept_overpayment import RentKeptOverpayment


async def list_transaction_ids_for_applicant(
    db: AsyncSession, *, organization_id: uuid.UUID, applicant_id: uuid.UUID,
) -> set[uuid.UUID]:
    """Payments whose extra this tenant's ledger keeps as an overpayment."""
    result = await db.execute(
        select(RentKeptOverpayment.transaction_id).where(
            RentKeptOverpayment.organization_id == organization_id,
            RentKeptOverpayment.applicant_id == applicant_id,
        ),
    )
    return set(result.scalars().all())


async def get_for_transaction(
    db: AsyncSession, *, organization_id: uuid.UUID, transaction_id: uuid.UUID,
) -> RentKeptOverpayment | None:
    result = await db.execute(
        select(RentKeptOverpayment).where(
            RentKeptOverpayment.organization_id == organization_id,
            RentKeptOverpayment.transaction_id == transaction_id,
        ),
    )
    return result.scalar_one_or_none()


async def keep(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    applicant_id: uuid.UUID,
    transaction_id: uuid.UUID,
) -> RentKeptOverpayment:
    """Record the choice for this payment under this tenant.

    A choice left from before the payment was re-attributed is moved to the
    tenant it is being made under now, since there is one per payment.
    """
    existing = await get_for_transaction(
        db, organization_id=organization_id, transaction_id=transaction_id,
    )
    if existing is not None:
        if existing.applicant_id != applicant_id:
            existing.applicant_id = applicant_id
            existing.user_id = user_id
            await db.flush()
        return existing
    row = RentKeptOverpayment(
        user_id=user_id,
        organization_id=organization_id,
        applicant_id=applicant_id,
        transaction_id=transaction_id,
    )
    db.add(row)
    await db.flush()
    return row


async def release(db: AsyncSession, *, row: RentKeptOverpayment) -> None:
    await db.delete(row)
    await db.flush()
