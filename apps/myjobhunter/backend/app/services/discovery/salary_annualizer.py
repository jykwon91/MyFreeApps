"""Convert a posted salary figure to a yearly amount so it can meet a yearly floor."""
from __future__ import annotations

import math
from decimal import Decimal

from app.core.enums import SalaryPeriod

# Pay periods in a working year: 2080 = 40 h x 52 weeks.
PERIODS_PER_YEAR: dict[str, int] = {
    SalaryPeriod.HOURLY: 2080,
    SalaryPeriod.MONTHLY: 12,
    SalaryPeriod.ANNUAL: 1,
}

# A converted figure may fall just short of the floor only because the posting
# rounded it: $8,333/month x 12 = $99,996 is a $100,000 job. Hourly and monthly
# amounts are compared against the floor x 0.995 (0.5% tolerance). Annual
# figures are compared exactly.
CONVERSION_FLOOR_FACTOR = 0.995


def has_convertible_period(period: object) -> bool:
    """Whether ``period`` is one ``annualize_salary`` can convert (any non-string is not)."""
    return isinstance(period, str) and period in PERIODS_PER_YEAR


def has_usable_amount(amount: object) -> bool:
    """Whether ``amount`` is a positive finite number, whatever its period."""
    return annualize_salary(amount, SalaryPeriod.ANNUAL) is not None


def annualize_salary(amount: float | int | Decimal | None | object, period: object) -> float | None:
    """Return ``amount`` per ``period`` as a yearly figure, or ``None`` if it can't be.

    ``None`` means "unknown": the amount is missing, not a positive finite
    number, or the period is missing or not one we convert. Callers keep such
    postings.
    """
    if not has_convertible_period(period):
        return None
    if isinstance(amount, bool) or not isinstance(amount, (int, float, Decimal)):
        return None
    multiplier = PERIODS_PER_YEAR[period]  # type: ignore[index]  # has_convertible_period made it a known str
    try:
        value = float(amount)
    except (ValueError, OverflowError):  # e.g. Decimal("sNaN"), an int too large for a float
        return None
    if not math.isfinite(value) or value <= 0:
        return None
    return value * multiplier


def is_below_annual_floor(
    amount: float | int | Decimal | None | object, period: object, floor: float,
) -> bool | None:
    """Whether ``amount`` per ``period`` is below the yearly ``floor``; ``None`` if unknown."""
    annual = annualize_salary(amount, period)
    if annual is None:
        return None
    if period != SalaryPeriod.ANNUAL:
        floor *= CONVERSION_FLOOR_FACTOR
    return annual < floor
