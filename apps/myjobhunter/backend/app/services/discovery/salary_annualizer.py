"""Convert a posted salary figure to a yearly amount so it can meet a yearly floor."""
from __future__ import annotations

from app.core.enums import SalaryPeriod

# Pay periods in a working year: 2080 = 40 h x 52 weeks, 260 = 5 days x 52 weeks.
PERIODS_PER_YEAR: dict[str, int] = {
    "hourly": 2080,
    "daily": 260,
    "weekly": 52,
    SalaryPeriod.MONTHLY: 12,
    SalaryPeriod.ANNUAL: 1,
}


def annualize_salary(amount: object, period: str | None) -> float | None:
    """Return ``amount`` per ``period`` as a yearly figure, or ``None`` if it can't be.

    ``None`` means "unknown": the amount is missing or not a number, or the
    period is missing or not one we convert. Callers keep such postings.
    """
    if period is None or isinstance(amount, bool) or not isinstance(amount, (int, float)):
        return None
    multiplier = PERIODS_PER_YEAR.get(period)
    if multiplier is None:
        return None
    return float(amount) * multiplier
