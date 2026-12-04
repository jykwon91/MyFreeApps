"""Keep one rent payment's extra as an overpayment, or count it toward later rent.

The host's choice is stored as the fixed amount they were offered, the charge
it was shown on and the payment's amount at the time. The allocator sets that
amount aside on every ledger read and spills the rest of the payment as usual,
so later changes to other payments or charges never grow or shrink it. If the
payment itself is edited, the choice stops applying until it is made again.
The payment's transaction is not touched.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from decimal import Decimal

from app.db.session import unit_of_work
from app.repositories.rent import rent_charge_repo, rent_kept_overpayment_repo
from app.services.rent import rent_ledger_service


class RentPaymentNotFoundError(LookupError):
    """No rent payment with that id on one of the caller's own tenants."""


class NothingToKeepError(ValueError):
    """The payment carries nothing past its first charge that could be kept."""


class KeptAmountChangedError(ValueError):
    """The ledger now offers a different amount than the host was shown."""


async def keep_overpayment(
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    transaction_id: uuid.UUID,
    as_of: _dt.date,
    kept_amount: Decimal,
) -> None:
    async with unit_of_work() as db:
        payment = await rent_charge_repo.get_payment(
            db, organization_id=organization_id,
            user_id=user_id, transaction_id=transaction_id,
        )
        if payment is None:
            raise RentPaymentNotFoundError(str(transaction_id))
        loaded = await rent_ledger_service.load_tenant_allocation(
            db,
            organization_id=organization_id,
            applicant_id=payment.applicant_id,
            as_of=as_of,
            ignore_choice_for=payment.id,
        )
        current = loaded.choices.get(payment.id)
        if (
            current is not None
            and current.payment_amount == payment.amount
            and current.kept_amount == kept_amount
        ):
            return
        offer = loaded.result.keepable_extra(payment.id)
        if offer is None:
            raise NothingToKeepError(str(transaction_id))
        if offer.amount != kept_amount:
            raise KeptAmountChangedError(str(transaction_id))
        await rent_kept_overpayment_repo.save(
            db,
            user_id=user_id,
            organization_id=organization_id,
            applicant_id=payment.applicant_id,
            transaction_id=payment.id,
            kept_amount=offer.amount,
            payment_amount=payment.amount,
            charge_id=offer.charge_id,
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
