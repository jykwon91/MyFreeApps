"""Payload for keeping a rent payment's extra as an overpayment."""
from __future__ import annotations

from decimal import Decimal

from pydantic import BaseModel, Field

from app.schemas.rent.rent_ledger_as_of import RentLedgerAsOf


class RentKeepOverpaymentRequest(BaseModel):
    # The date of the ledger view the host chose from, so the server works the
    # extra out from the same charges they saw.
    as_of: RentLedgerAsOf
    # The amount the host was offered. Rejected if the ledger now offers a
    # different one, so a stale screen never keeps a number nobody saw.
    kept_amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
