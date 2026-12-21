"""The salary floor compares yearly amounts, whatever period the posting quotes.

``salary_min`` is hourly, monthly or yearly depending on ``salary_period``;
comparing the raw figure to a yearly floor dropped valid hourly postings.
Unknown or missing information keeps the posting: dropping a valid job is the
worse error.
"""
from __future__ import annotations

from typing import Any
from unittest.mock import patch

import httpx
import pytest

from app.services.discovery.discovery_post_fetch_filters import apply_post_fetch_filters
from app.services.discovery.salary_annualizer import PERIODS_PER_YEAR, annualize_salary
from app.services.discovery.sources.jsearch import search
from tests.test_jsearch_adapter import _client_with_handler, _ok_envelope, _realistic_job

_FLOOR = 100_000


def _posting(**overrides: Any) -> dict:
    base: dict[str, Any] = {
        "title": "Engineer",
        "company_name": "Acme",
        "description": "",
        "source_publisher": "LinkedIn",
        "salary_min": None,
        "salary_max": None,
        "salary_period": "annual",
        "salary_currency": "USD",
    }
    base.update(overrides)
    return base


def _kept(**overrides: Any) -> bool:
    return len(apply_post_fetch_filters([_posting(**overrides)], {"min_salary_usd": _FLOOR})) == 1


class TestAnnualizeSalary:
    @pytest.mark.parametrize(
        ("period", "factor"),
        [("hourly", 2080), ("daily", 260), ("weekly", 52), ("monthly", 12), ("annual", 1)],
    )
    def test_converts_each_period(self, period: str, factor: int) -> None:
        assert annualize_salary(10, period) == 10 * factor

    def test_covers_exactly_the_documented_periods(self) -> None:
        assert set(PERIODS_PER_YEAR) == {"hourly", "daily", "weekly", "monthly", "annual"}

    @pytest.mark.parametrize("period", [None, "", "fortnightly", "YEAR", "Annual"])
    def test_unknown_or_missing_period_is_unknown(self, period: str | None) -> None:
        assert annualize_salary(50, period) is None

    @pytest.mark.parametrize("amount", [None, "50", True, [50]])
    def test_missing_or_non_numeric_amount_is_unknown(self, amount: object) -> None:
        assert annualize_salary(amount, "hourly") is None

    def test_zero_amount_converts_to_zero(self) -> None:
        assert annualize_salary(0, "hourly") == 0.0


# One row per period: (period, amount that annualizes just below the floor,
# exactly at it, just above it).
_BOUNDARIES = [
    ("hourly", _FLOOR / 2080 - 0.01, _FLOOR / 2080, _FLOOR / 2080 + 0.01),
    ("daily", _FLOOR / 260 - 0.01, _FLOOR / 260, _FLOOR / 260 + 0.01),
    ("weekly", _FLOOR / 52 - 0.01, _FLOOR / 52, _FLOOR / 52 + 0.01),
    ("monthly", _FLOOR / 12 - 0.01, _FLOOR / 12, _FLOOR / 12 + 0.01),
    ("annual", _FLOOR - 1, _FLOOR, _FLOOR + 1),
]


class TestSalaryFloorByPeriod:
    @pytest.mark.parametrize(("period", "below", "at", "above"), _BOUNDARIES)
    def test_below_at_and_above_the_floor(
        self, period: str, below: float, at: float, above: float,
    ) -> None:
        assert not _kept(salary_min=below, salary_period=period)
        assert _kept(salary_min=at, salary_period=period)
        assert _kept(salary_min=above, salary_period=period)

    def test_hourly_wage_is_no_longer_compared_raw(self) -> None:
        """$60/h is $124,800 a year: the old raw comparison (60 < 100000) dropped it."""
        assert _kept(salary_min=60, salary_period="hourly")

    def test_low_hourly_wage_is_still_dropped(self) -> None:
        assert not _kept(salary_min=30, salary_period="hourly")

    def test_monthly_figure_is_converted(self) -> None:
        assert _kept(salary_min=9_000, salary_period="monthly")
        assert not _kept(salary_min=7_000, salary_period="monthly")

    @pytest.mark.parametrize("period", [None, "fortnightly", ""])
    @pytest.mark.parametrize("amount", [30, 60, 5_000, 50_000, 500_000])
    def test_unknown_period_keeps_the_posting_whatever_the_amount(
        self, period: str | None, amount: float,
    ) -> None:
        assert _kept(salary_min=amount, salary_period=period)

    def test_posting_without_a_period_key_is_kept(self) -> None:
        posting = _posting(salary_min=50)
        del posting["salary_period"]
        assert apply_post_fetch_filters([posting], {"min_salary_usd": _FLOOR}) == [posting]

    @pytest.mark.parametrize("period", ["hourly", "monthly", "annual", None])
    @pytest.mark.parametrize("salary_max", [None, 10, 1_000_000])
    def test_missing_min_keeps_the_posting_whatever_the_max(
        self, period: str | None, salary_max: float | None,
    ) -> None:
        assert _kept(salary_min=None, salary_max=salary_max, salary_period=period)

    @pytest.mark.parametrize("currency", ["USD", None])
    def test_currency_presence_does_not_change_the_outcome(self, currency: str | None) -> None:
        assert _kept(salary_min=60, salary_period="hourly", salary_currency=currency)
        assert not _kept(salary_min=30, salary_period="hourly", salary_currency=currency)

    def test_no_floor_configured_keeps_everything(self) -> None:
        postings = [_posting(salary_min=1, salary_period="hourly")]
        assert apply_post_fetch_filters(postings, {}) == postings


@pytest.mark.asyncio
async def test_replayed_jsearch_payloads_keep_hourly_and_drop_underpaid() -> None:
    """Real-shaped JSearch results (the adapter test's fixture) through adapter and filter."""
    jobs = [
        _realistic_job(job_id="hourly-ok", job_min_salary=60, job_max_salary=80, job_salary_period="HOUR"),
        _realistic_job(job_id="hourly-low", job_min_salary=30, job_max_salary=40, job_salary_period="HOUR"),
        _realistic_job(job_id="monthly-ok", job_min_salary=9000, job_max_salary=11000, job_salary_period="MONTH"),
        _realistic_job(job_id="monthly-low", job_min_salary=5000, job_max_salary=6000, job_salary_period="MONTH"),
        _realistic_job(job_id="year-ok", job_min_salary=150000, job_max_salary=190000, job_salary_period="YEAR"),
        _realistic_job(job_id="year-low", job_min_salary=70000, job_max_salary=90000, job_salary_period="YEAR"),
        _realistic_job(job_id="week-unmapped", job_min_salary=500, job_max_salary=900, job_salary_period="WEEK"),
        _realistic_job(job_id="undisclosed"),
    ]

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=_ok_envelope(jobs))

    with patch.object(httpx, "AsyncClient", lambda *a, **kw: _client_with_handler(handler)):
        postings = await search(query="x", api_key="test-key")

    kept = apply_post_fetch_filters(postings, {"min_salary_usd": _FLOOR})

    assert [p["source_external_id"] for p in kept] == [
        "hourly-ok", "monthly-ok", "year-ok", "week-unmapped", "undisclosed",
    ]
