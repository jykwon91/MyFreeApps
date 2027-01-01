"""The salary fields of a Lever posting.

Lever's v0 postings feed carries at most one ``salaryRange`` object per posting,
and omits the key when the posting states no pay::

    {"min": 80000, "max": 95000, "currency": "USD", "interval": "per-year-salary"}

Amounts are in the posting's own currency, in major units (``24.5`` is 24.50),
as the employer typed them. Nothing here converts a currency, reorders a pair
or fills a field the posting left out. A range whose period, currency or
amounts can't be stated as the model's columns allow is dropped whole
(all four fields ``None``), never half-mapped (including an amount implausible
for its period, see ``salary_plausibility``): an amount with no period or
currency would be read as dollars a year.
"""
from __future__ import annotations

from typing import Any

from app.core.currency_code import normalize_currency_code
from app.core.enums import SalaryPeriod
from app.services.discovery.sources.salary_plausibility import fits_column, is_storable_range

# Lever ``interval`` values the discovered_jobs.salary_period CHECK can hold.
# Any other interval is not mapped: ``bi-week-salary`` and the like have no
# column value, and Lever's own data mislabels them (a "$22/hr" posting
# arrives as ``bi-week-salary`` 22-22), so converting them would invent a figure.
_PERIOD_BY_INTERVAL: dict[str, str] = {
    "per-year-salary": SalaryPeriod.ANNUAL,
    "per-month-salary": SalaryPeriod.MONTHLY,
    "per-hour-wage": SalaryPeriod.HOURLY,
}

_NO_SALARY: dict[str, Any] = {
    "salary_min": None,
    "salary_max": None,
    "salary_currency": None,
    "salary_period": None,
}


def _amount(value: object) -> float | None:
    """The amount as a positive finite number the column holds, else ``None``."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = float(value)
    return number if fits_column(number) else None


def lever_salary_fields(raw: dict[str, Any]) -> dict[str, Any]:
    """The ``salary_*`` columns for one Lever posting; all ``None`` when it states none usable."""
    salary_range = raw.get("salaryRange")
    if not isinstance(salary_range, dict):
        return dict(_NO_SALARY)

    interval = salary_range.get("interval")
    period = _PERIOD_BY_INTERVAL.get(interval) if isinstance(interval, str) else None
    currency = normalize_currency_code(salary_range.get("currency"))
    low, high = _amount(salary_range.get("min")), _amount(salary_range.get("max"))
    # A bound that is present but unusable makes the whole range untrustworthy;
    # only an absent bound is a minimum-only or maximum-only range.
    unusable_bound = (low is None and salary_range.get("min") is not None) or (
        high is None and salary_range.get("max") is not None
    )
    if period is None or currency is None or unusable_bound or (low is None and high is None):
        return dict(_NO_SALARY)
    if low is not None and high is not None and low > high:
        return dict(_NO_SALARY)
    if not is_storable_range(low, high, period):
        return dict(_NO_SALARY)

    return {
        "salary_min": low,
        "salary_max": high,
        "salary_currency": currency,
        "salary_period": period,
    }
