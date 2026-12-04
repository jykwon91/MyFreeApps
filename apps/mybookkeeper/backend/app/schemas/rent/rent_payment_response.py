"""A rent payment as it appears in the ledger's payment list."""
from __future__ import annotations

import datetime as _dt
import uuid
from decimal import Decimal

from pydantic import BaseModel


class RentPaymentResponse(BaseModel):
    transaction_id: uuid.UUID
    paid_on: _dt.date
    amount: Decimal
    payer_name: str | None = None
    payment_method: str | None = None
    # Amount of this payment not yet consumed by any charge — the tenant is
    # paid ahead. Zero for a fully applied payment.
    unapplied: Decimal
    # The periods this payment settled, e.g. ["August 2026", "September 2026"].
    # Empty when the payment is entirely unapplied.
    applied_to: list[str]
    # The landlord chose to keep this payment's extra on the first charge it
    # lands on rather than count it toward later rent.
    keeps_overpayment: bool
    # What that choice leaves on the charge right now. Zero when the payment no
    # longer pays past its first charge (edited, or the charge was waived).
    overpaid: Decimal
    # Keeping the extra would change the ledger: the payment carries money past
    # the first charge it lands on and is not already kept.
    can_keep_overpayment: bool
