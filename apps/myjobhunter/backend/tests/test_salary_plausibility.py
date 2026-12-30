"""Limits on the salary amounts a discovered job stores, shared by every adapter."""
from __future__ import annotations

from typing import Any

import pytest

from app.services.discovery.sources import jsearch
from app.services.discovery.sources.lever_salary import lever_salary_fields
from app.services.discovery.sources.salary_plausibility import fits_column, is_storable_range
from tests.jsearch_support import realistic_job

_NOTHING = {"salary_min": None, "salary_max": None, "salary_currency": None, "salary_period": None}


@pytest.mark.parametrize(
    ("amount", "expected"),
    [
        (0.01, True),
        (9999999999.99, True),
        (9999999999.994, True),
        (9999999999.995, False),  # rounds to 10**10: Postgres numeric overflow
        (10**10, False),
        (0, False),
        (-1.0, False),
        (float("nan"), False),
        (float("inf"), False),
    ],
)
def test_fits_column_edges(amount: float, expected: bool) -> None:
    assert fits_column(amount) is expected


@pytest.mark.parametrize(
    ("low", "high", "period", "expected"),
    [
        (999.99, 5000.0, "annual", False),
        (1000.0, 5000.0, "annual", True),
        (45.0, 60.0, "annual", False),
        (1.0, 1000.0, "hourly", True),
        (1.0, 1000.01, "hourly", False),
        (90000.0, 95000.0, "hourly", False),
        (None, 90000.0, "hourly", False),
        (999.99, None, "annual", False),
        (50.0, 5000.0, "monthly", True),
        (50.0, 5000.0, None, True),
        (50.0, 10.0**10, None, False),
        (None, None, "annual", True),
    ],
)
def test_is_storable_range(low: float | None, high: float | None, period: str | None, expected: bool) -> None:
    assert is_storable_range(low, high, period) is expected


def _lever(low: float, high: float, interval: str) -> dict[str, Any]:
    return lever_salary_fields(
        {"salaryRange": {"min": low, "max": high, "currency": "USD", "interval": interval}},
    )


@pytest.mark.parametrize(
    ("low", "high", "interval"),
    [
        (45, 60, "per-year-salary"),
        (999.99, 5000, "per-year-salary"),
        (90000, 95000, "per-hour-wage"),
        (20, 1000.01, "per-hour-wage"),
        (1, 9999999999.995, "per-month-salary"),
    ],
)
def test_lever_drops_whole_range_that_is_implausible_for_its_period(low: float, high: float, interval: str) -> None:
    assert _lever(low, high, interval) == _NOTHING


@pytest.mark.parametrize(
    ("low", "high", "interval", "period"),
    [
        (1000, 5000, "per-year-salary", "annual"),
        (20, 1000, "per-hour-wage", "hourly"),
        (1, 9999999999.99, "per-month-salary", "monthly"),
    ],
)
def test_lever_keeps_range_on_the_boundary(low: float, high: float, interval: str, period: str) -> None:
    assert _lever(low, high, interval) == {
        "salary_min": float(low), "salary_max": float(high), "salary_currency": "USD", "salary_period": period,
    }


def _jsearch(low: object, high: object, period: str) -> dict[str, Any]:
    return jsearch._normalize(
        realistic_job(job_min_salary=low, job_max_salary=high, job_salary_period=period, job_salary_currency="USD"),
    )


@pytest.mark.parametrize(
    ("low", "high", "period"),
    [(45, 60, "YEAR"), (90000, 95000, "HOUR"), (1, 9999999999.995, "MONTH"), (50000, float("inf"), "YEAR")],
)
def test_jsearch_drops_whole_range_that_cannot_be_stored(low: object, high: object, period: str) -> None:
    normalized = _jsearch(low, high, period)
    assert {key: normalized[key] for key in _NOTHING} == _NOTHING


def test_jsearch_keeps_range_on_the_boundary() -> None:
    normalized = _jsearch(1000, 1000, "YEAR")
    assert (normalized["salary_min"], normalized["salary_period"], normalized["salary_currency"]) == (1000.0, "annual", "USD")
    assert _jsearch(20, 1000, "HOUR")["salary_period"] == "hourly"
