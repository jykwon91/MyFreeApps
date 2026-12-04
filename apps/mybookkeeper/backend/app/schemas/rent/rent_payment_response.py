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
    # A keep-overpayment choice is stored for this payment. True whether or
    # not it applies right now, so the choice can always be seen and undone.
    keeps_overpayment: bool
    # The amount that choice sets aside right now. Zero when it does not apply.
    overpaid: Decimal
    # The payment's amount has changed since the choice was made, so the kept
    # amount no longer describes it and is not applied until chosen again.
    keep_choice_outdated: bool
    # What keeping this payment's extra would set aside, as offered now. Zero
    # when there is nothing to offer: no extra, an applied choice, or the
    # payment only overflows because an earlier payment spilled into its charge.
    keepable_overpayment: Decimal
