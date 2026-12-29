"""The posted salary, date and remote flag of a schema.org JobPosting."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

from app.core.currency_code import normalize_currency_code
from app.core.enums import RemoteType, SalaryPeriod
from app.core.numbers import finite_or_none

# schema.org ``unitText`` (QuantitativeValue) to the stored salary periods. Weeks
# and days have no stored period, so they keep their own word rather than being
# dropped (a weekly figure read as a yearly one would be wrong).
_UNIT_PERIODS: dict[str, str] = {
    "YEAR": SalaryPeriod.ANNUAL,
    "YEARLY": SalaryPeriod.ANNUAL,
    "ANNUAL": SalaryPeriod.ANNUAL,
    "MONTH": SalaryPeriod.MONTHLY,
    "MONTHLY": SalaryPeriod.MONTHLY,
    "HOUR": SalaryPeriod.HOURLY,
    "HOURLY": SalaryPeriod.HOURLY,
    "WEEK": "week",
    "WEEKLY": "week",
    "DAY": "day",
    "DAILY": "day",
}

_TELECOMMUTE = "TELECOMMUTE"


@dataclass(frozen=True, slots=True)
class SchemaSalary:
    minimum: float | None = None
    maximum: float | None = None
    currency: str | None = None
    period: str | None = None


def parse_base_salary(value: object) -> SchemaSalary:
    """``baseSalary``: a MonetaryAmount whose ``value`` is a QuantitativeValue or a bare number."""
    if not isinstance(value, dict):
        return SchemaSalary()
    currency = normalize_currency_code(value.get("currency"))
    amount = value.get("value")
    if isinstance(amount, dict):
        exact = _amount(amount.get("value"))
        minimum = _amount(amount.get("minValue"))
        maximum = _amount(amount.get("maxValue"))
        if minimum is None and maximum is None:
            minimum = maximum = exact
        unit = amount.get("unitText")
        period = _UNIT_PERIODS.get(unit.strip().upper()) if isinstance(unit, str) else None
        return SchemaSalary(minimum, maximum, currency, period)
    exact = _amount(amount)
    return SchemaSalary(exact, exact, currency, None)


def parse_date_posted(value: object) -> datetime | None:
    """``datePosted`` (an ISO date or datetime) as a UTC-aware datetime, else ``None``."""
    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def parse_remote_type(value: object) -> str | None:
    """``jobLocationType``: only ``TELECOMMUTE`` says anything, and it says remote."""
    candidates = value if isinstance(value, list) else [value]
    for candidate in candidates:
        if isinstance(candidate, str) and candidate.strip().upper() == _TELECOMMUTE:
            return RemoteType.REMOTE
    return None


def _amount(value: object) -> float | None:
    """A positive-or-zero JSON number, or a numeric string (thousands commas allowed), as a float."""
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        return None
    try:
        number = float(value.replace(",", "") if isinstance(value, str) else value)
    except (ValueError, OverflowError):  # a string that isn't a number; an int too large for a float
        return None
    return finite_or_none(number)
