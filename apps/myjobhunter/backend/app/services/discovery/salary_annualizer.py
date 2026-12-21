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


def has_convertible_period(period: str | None) -> bool:
    """Whether ``period`` is one ``annualize_salary`` can convert."""
    return period in PERIODS_PER_YEAR


def annualize_salary(amount: float | int | Decimal | None, period: str | None) -> float | None:
    """Return ``amount`` per ``period`` as a yearly figure, or ``None`` if it can't be.

    ``None`` means "unknown": the amount is missing, not a positive finite
    number, or the period is missing or not one we convert. Callers keep such
    postings.
    """
    if period is None or isinstance(amount, bool) or not isinstance(amount, (int, float, Decimal)):
        return None
    multiplier = PERIODS_PER_YEAR.get(period)
    if multiplier is None:
        return None
    try:
        value = float(amount)
    except (ValueError, OverflowError):  # e.g. Decimal("sNaN"), an int too large for a float
        return None
    if not math.isfinite(value) or value <= 0:
        return None
    return value * multiplier


def is_below_annual_floor(
    amount: float | int | Decimal | None, period: str | None, floor: float,
) -> bool | None:
    """Whether ``amount`` per ``period`` is below the yearly ``floor``; ``None`` if unknown."""
    annual = annualize_salary(amount, period)
    if annual is None:
        return None
    if period != SalaryPeriod.ANNUAL:
        floor *= CONVERSION_FLOOR_FACTOR
    return annual < floor
