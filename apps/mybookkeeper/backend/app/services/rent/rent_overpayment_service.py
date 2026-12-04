"""Keep one rent payment's extra as an overpayment, or count it toward later rent.

Only the landlord's choice is stored. What the choice does is worked out by the
allocator on every ledger read, so editing, re-dating or re-attributing the
payment, or waiving the charge it lands on, never leaves a stale result behind.
The payment's transaction is not touched.
"""
from __future__ import annotations

import uuid

from app.db.session import unit_of_work
from app.repositories.rent import rent_charge_repo, rent_kept_overpayment_repo


class RentPaymentNotFoundError(LookupError):
    """No rent payment with that id on one of the caller's own tenants."""


async def keep_overpayment(
    *, organization_id: uuid.UUID, user_id: uuid.UUID, transaction_id: uuid.UUID,
) -> None:
    async with unit_of_work() as db:
        payment = await rent_charge_repo.get_payment(
            db, organization_id=organization_id,
            user_id=user_id, transaction_id=transaction_id,
        )
        if payment is None:
            raise RentPaymentNotFoundError(str(transaction_id))
        await rent_kept_overpayment_repo.keep(
            db,
            user_id=user_id,
            organization_id=organization_id,
            applicant_id=payment.applicant_id,
            transaction_id=payment.id,
        )


async def count_toward_later_rent(
    *, organization_id: uuid.UUID, user_id: uuid.UUID, transaction_id: uuid.UUID,
) -> None:
    """Undo ``keep_overpayment``: the extra spills forward again. Idempotent."""
    async with unit_of_work() as db:
        payment = await rent_charge_repo.get_payment(
            db, organization_id=organization_id,
            user_id=user_id, transaction_id=transaction_id,
        )
        if payment is None:
            raise RentPaymentNotFoundError(str(transaction_id))
        row = await rent_kept_overpayment_repo.get_for_transaction(
            db, organization_id=organization_id, transaction_id=payment.id,
        )
        if row is not None:
            await rent_kept_overpayment_repo.release(db, row=row)
