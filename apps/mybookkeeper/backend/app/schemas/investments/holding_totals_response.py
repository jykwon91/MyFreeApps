"""The holdings shown, added up.

``cost_basis_cents`` adds the holdings whose cost basis is known; gain/loss
covers only the holdings that have both a value and a cost basis, and its
percent is of their cost basis.

``value_cents`` is the sum of the known values and stays a number so a client
built before ``known_value_cents`` still reads it; with nothing priced it is 0,
which is not a value. ``known_value_cents`` is that sum, or ``None`` when there
are holdings and none has a value, and ``unpriced_count`` is how many holdings
the sum leaves out.
"""
from __future__ import annotations

from pydantic import BaseModel


class HoldingTotalsResponse(BaseModel):
    value_cents: int
    known_value_cents: int | None
    unpriced_count: int
    cost_basis_cents: int | None = None
    gain_loss_cents: int | None = None
    gain_loss_percent: float | None = None
