"""Which posted salary amounts a discovered job may store.

Every adapter that maps a posting's pay checks it here, so the limits live in
one place. A range that fails is dropped whole by the adapter (all four
``salary_*`` fields ``None``), never half-mapped.
"""
from __future__ import annotations

import math
from decimal import ROUND_HALF_UP, Decimal

from app.core.enums import SalaryPeriod

# discovered_jobs.salary_min/max are Numeric(12, 2): 10 integer digits.
_COLUMN_LIMIT = Decimal(10) ** 10
_CENTS = Decimal("0.01")

# Postings label their own period, and some label it wrong: a yearly figure tagged
# hourly would show as "$90,000 / hour", an hourly one tagged yearly as "$45 / year".
# No real yearly pay is under $1,000 and no real hourly wage is over $1,000.
MIN_ANNUAL_AMOUNT = 1_000.0
MAX_HOURLY_AMOUNT = 1_000.0


def fits_column(amount: float) -> bool:
    """Whether ``amount`` is a positive finite number Postgres stores in Numeric(12, 2).

    The database rounds to cents before checking the digits, so an amount that
    rounds up to 10**10 (9999999999.995) overflows although it is below 10**10.
    """
    if not math.isfinite(amount) or amount <= 0:
        return False
    return Decimal(repr(amount)).quantize(_CENTS, rounding=ROUND_HALF_UP) < _COLUMN_LIMIT


def _is_plausible_for_period(amount: float, period: str | None) -> bool:
    if period == SalaryPeriod.ANNUAL:
        return amount >= MIN_ANNUAL_AMOUNT
    if period == SalaryPeriod.HOURLY:
        return amount <= MAX_HOURLY_AMOUNT
    return True


def is_storable_range(low: float | None, high: float | None, period: str | None) -> bool:
    """Whether every stated bound fits the column and is plausible for ``period``.

    An absent bound (``None``) is skipped. ``period`` is ``None`` when the
    posting gave none or one the model doesn't hold: only the column limit applies.
    """
    return all(
        fits_column(amount) and _is_plausible_for_period(amount, period)
        for amount in (low, high)
        if amount is not None
    )
