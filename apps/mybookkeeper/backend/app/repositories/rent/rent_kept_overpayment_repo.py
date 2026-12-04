"""Repository for ``rent_kept_overpayments``: which payments keep their extra.

Writes go through the ORM (``add`` / attribute changes / ``delete`` on a loaded
row) so the audit listener records each choice, each change and each reversal.
"""
from __future__ import annotations

import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.rent.rent_kept_overpayment import RentKeptOverpayment


async def list_for_applicant(
    db: AsyncSession, *, organization_id: uuid.UUID, applicant_id: uuid.UUID,
) -> list[RentKeptOverpayment]:
    """The choices this tenant's ledger applies."""
    result = await db.execute(
        select(RentKeptOverpayment).where(
            RentKeptOverpayment.organization_id == organization_id,
            RentKeptOverpayment.applicant_id == applicant_id,
        ),
    )
    return list(result.scalars().all())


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


async def save(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    applicant_id: uuid.UUID,
    transaction_id: uuid.UUID,
    kept_amount: Decimal,
    payment_amount: Decimal,
    charge_id: uuid.UUID,
) -> RentKeptOverpayment:
    """Record the choice for this payment, replacing any earlier one.

    There is one choice per payment. Two requests racing to make the first one
    both try to insert; the loser's insert fails on the unique constraint inside
    its savepoint and it updates the winner's row instead of failing.
    """
    values = {
        "user_id": user_id,
        "applicant_id": applicant_id,
        "kept_amount": kept_amount,
        "payment_amount": payment_amount,
        "charge_id": charge_id,
    }
    existing = await get_for_transaction(
        db, organization_id=organization_id, transaction_id=transaction_id,
    )
    if existing is None:
        row = RentKeptOverpayment(
            organization_id=organization_id, transaction_id=transaction_id, **values,
        )
        try:
            async with db.begin_nested():
                db.add(row)
            return row
        except IntegrityError:
            existing = await get_for_transaction(
                db, organization_id=organization_id, transaction_id=transaction_id,
            )
            if existing is None:
                raise
    for name, value in values.items():
        setattr(existing, name, value)
    await db.flush()
    return existing


async def release(db: AsyncSession, *, row: RentKeptOverpayment) -> None:
    await db.delete(row)
    await db.flush()
