"""The salary floor compares yearly amounts, whatever period the posting quotes.

``salary_min`` is hourly, monthly or yearly depending on ``salary_period``;
comparing the raw figure to a yearly floor dropped valid hourly postings.
Unknown or missing information keeps the posting: dropping a valid job is the
worse error.
"""
from __future__ import annotations

import logging
import math
import uuid
from decimal import Decimal
from typing import Any
from unittest.mock import patch

import httpx
import pytest

from app.core.enums import SalaryPeriod
from app.services.discovery.discovery_post_fetch_filters import apply_post_fetch_filters
from app.services.discovery.salary_annualizer import (
    CONVERSION_FLOOR_FACTOR,
    PERIODS_PER_YEAR,
    annualize_salary,
)
from app.services.discovery.sources.jsearch import search
from tests.http_support import client_with_handler
from tests.jsearch_support import ok_envelope, realistic_job

_FLOOR = 100_000


def _posting(**overrides: Any) -> dict:
    base: dict[str, Any] = {
        "title": "Engineer",
        "company_name": "Acme",
        "description": "",
        "source_publisher": "LinkedIn",
        "salary_min": None,
        "salary_max": None,
        "salary_period": SalaryPeriod.ANNUAL,
        "salary_currency": "USD",
    }
    base.update(overrides)
    return base


def _kept(**overrides: Any) -> bool:
    return len(apply_post_fetch_filters([_posting(**overrides)], {"min_salary_usd": _FLOOR})) == 1


class TestAnnualizeSalary:
    @pytest.mark.parametrize(
        ("period", "factor"),
        [(SalaryPeriod.HOURLY, 2080), (SalaryPeriod.MONTHLY, 12), (SalaryPeriod.ANNUAL, 1)],
    )
    def test_converts_each_period(self, period: str, factor: int) -> None:
        assert annualize_salary(10, period) == 10 * factor

    def test_decimal_amounts_are_converted(self) -> None:
        assert annualize_salary(Decimal("8333.33"), SalaryPeriod.MONTHLY) == pytest.approx(99_999.96)

    def test_covers_exactly_the_supported_periods(self) -> None:
        assert set(PERIODS_PER_YEAR) == set(SalaryPeriod.ALL)

    @pytest.mark.parametrize("period", [None, "", "weekly", "daily", "YEAR", "Annual", ["hourly"], {"a": 1}, 1])
    def test_unknown_or_missing_period_is_unknown(self, period: object) -> None:
        assert annualize_salary(50, period) is None

    def test_a_decimal_signalling_nan_is_unknown_not_an_error(self) -> None:
        assert annualize_salary(Decimal("sNaN"), SalaryPeriod.HOURLY) is None

    def test_an_int_too_large_for_a_float_is_unknown_not_an_error(self) -> None:
        assert annualize_salary(10**400, SalaryPeriod.HOURLY) is None

    @pytest.mark.parametrize(
        "amount",
        [None, "50", True, [50], 0, 0.0, -5, Decimal("-1"), math.nan, math.inf, -math.inf, Decimal("NaN")],
    )
    def test_missing_non_numeric_non_positive_or_non_finite_amount_is_unknown(self, amount: object) -> None:
        assert annualize_salary(amount, SalaryPeriod.HOURLY) is None  # type: ignore[arg-type]


# One row per period: (period, an amount clearly below the floor, exactly at it,
# clearly above it). Annual is exact; the rounding tolerance has its own tests.
_BOUNDARIES = [
    (SalaryPeriod.HOURLY, 0.9 * _FLOOR / 2080, _FLOOR / 2080, 1.1 * _FLOOR / 2080),
    (SalaryPeriod.MONTHLY, 0.9 * _FLOOR / 12, _FLOOR / 12, 1.1 * _FLOOR / 12),
    (SalaryPeriod.ANNUAL, _FLOOR - 1, _FLOOR, _FLOOR + 1),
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
        assert _kept(salary_min=60, salary_period=SalaryPeriod.HOURLY)

    def test_low_hourly_wage_is_still_dropped(self) -> None:
        assert not _kept(salary_min=30, salary_period=SalaryPeriod.HOURLY)

    def test_monthly_figure_is_converted(self) -> None:
        assert _kept(salary_min=9_000, salary_period=SalaryPeriod.MONTHLY)
        assert not _kept(salary_min=7_000, salary_period=SalaryPeriod.MONTHLY)

    @pytest.mark.parametrize("period", [None, "weekly", "daily", ""])
    @pytest.mark.parametrize("amount", [30, 60, 5_000, 50_000, 500_000])
    def test_unknown_period_keeps_the_posting_whatever_the_amount(
        self, period: str | None, amount: float,
    ) -> None:
        assert _kept(salary_min=amount, salary_period=period)

    @pytest.mark.parametrize("period", [["hourly"], {"a": 1}, 1, 2.5])
    def test_a_non_string_period_is_kept_without_raising(self, period: object) -> None:
        assert _kept(salary_min=30, salary_period=period)

    def test_posting_without_a_period_key_is_kept(self) -> None:
        posting = _posting(salary_min=50)
        del posting["salary_period"]
        assert apply_post_fetch_filters([posting], {"min_salary_usd": _FLOOR}) == [posting]

    @pytest.mark.parametrize("period", [SalaryPeriod.HOURLY, SalaryPeriod.MONTHLY, SalaryPeriod.ANNUAL, None])
    @pytest.mark.parametrize("salary_max", [None, 10, 1_000_000])
    def test_missing_min_keeps_the_posting_whatever_the_max(
        self, period: str | None, salary_max: float | None,
    ) -> None:
        assert _kept(salary_min=None, salary_max=salary_max, salary_period=period)

    @pytest.mark.parametrize("currency", ["USD", "usd", " USD "])
    def test_a_dollar_salary_is_compared(self, currency: str) -> None:
        assert _kept(salary_min=60, salary_period=SalaryPeriod.HOURLY, salary_currency=currency)
        assert not _kept(salary_min=30, salary_period=SalaryPeriod.HOURLY, salary_currency=currency)

    @pytest.mark.parametrize("currency", ["GBP", "CAD", "AUD", "EUR", None, "", "US$", 840, ["USD"]])
    @pytest.mark.parametrize("amount", [30, 60_000, 50_000, 500_000])
    def test_a_salary_that_is_not_in_dollars_is_never_compared_to_the_dollar_floor(
        self, currency: object, amount: float,
    ) -> None:
        assert _kept(salary_min=amount, salary_period=SalaryPeriod.ANNUAL, salary_currency=currency)

    def test_a_posting_without_a_currency_key_is_kept(self) -> None:
        posting = _posting(salary_min=50)
        del posting["salary_currency"]
        assert apply_post_fetch_filters([posting], {"min_salary_usd": _FLOOR}) == [posting]

    def test_only_salary_min_is_compared_never_salary_max(self) -> None:
        """min 80k / max 200k annual against a 150k floor is dropped: the filter compares salary_min only."""
        floor = {"min_salary_usd": 150_000}
        posting = _posting(salary_min=80_000, salary_max=200_000, salary_period=SalaryPeriod.ANNUAL)
        assert apply_post_fetch_filters([posting], floor) == []

    @pytest.mark.parametrize("amount", [0, -1, math.nan, math.inf, Decimal("0")])
    def test_non_positive_or_non_finite_min_is_kept(self, amount: object) -> None:
        assert _kept(salary_min=amount, salary_period=SalaryPeriod.HOURLY)

    def test_decimal_min_is_compared_as_a_number(self) -> None:
        assert _kept(salary_min=Decimal("60"), salary_period=SalaryPeriod.HOURLY)
        assert not _kept(salary_min=Decimal("30"), salary_period=SalaryPeriod.HOURLY)

    def test_rounded_monthly_figures_of_a_100k_job_pass(self) -> None:
        assert _kept(salary_min=8_333, salary_period=SalaryPeriod.MONTHLY)  # 99,996 a year
        assert _kept(salary_min=8_333.33, salary_period=SalaryPeriod.MONTHLY)  # 99,999.96

    def test_rounded_hourly_figure_of_a_100k_job_passes(self) -> None:
        assert _kept(salary_min=48.07, salary_period=SalaryPeriod.HOURLY)  # 99,985.60 a year

    def test_a_monthly_figure_clearly_below_the_floor_is_still_dropped(self) -> None:
        assert not _kept(salary_min=8_000, salary_period=SalaryPeriod.MONTHLY)  # 96,000 a year

    def test_tolerance_edge_is_the_floor_times_the_factor(self) -> None:
        assert CONVERSION_FLOOR_FACTOR == 0.995
        edge = _FLOOR * CONVERSION_FLOOR_FACTOR / 12
        # Offsets, not the exact edge, so float rounding can't decide the outcome.
        assert _kept(salary_min=edge + 0.01, salary_period=SalaryPeriod.MONTHLY)
        assert not _kept(salary_min=edge - 0.01, salary_period=SalaryPeriod.MONTHLY)

    def test_a_posting_that_breaks_the_float_conversion_is_kept(self) -> None:
        assert _kept(salary_min=Decimal("sNaN"), salary_period=SalaryPeriod.HOURLY)
        assert _kept(salary_min=10**400, salary_period=SalaryPeriod.HOURLY)

    def test_annual_figures_get_no_tolerance(self) -> None:
        assert not _kept(salary_min=99_996, salary_period=SalaryPeriod.ANNUAL)

    def test_no_floor_configured_keeps_everything(self) -> None:
        postings = [_posting(salary_min=1, salary_period=SalaryPeriod.HOURLY)]
        assert apply_post_fetch_filters(postings, {}) == postings


@pytest.mark.asyncio
async def test_replayed_jsearch_payloads_keep_hourly_and_drop_underpaid() -> None:
    """Real-shaped JSearch results (the adapter test's fixture) through adapter and filter."""
    jobs = [
        realistic_job(job_id="hourly-ok", job_min_salary=60, job_max_salary=80, job_salary_period="HOUR"),
        realistic_job(job_id="hourly-low", job_min_salary=30, job_max_salary=40, job_salary_period="HOUR"),
        realistic_job(job_id="monthly-ok", job_min_salary=9000, job_max_salary=11000, job_salary_period="MONTH"),
        realistic_job(job_id="monthly-low", job_min_salary=5000, job_max_salary=6000, job_salary_period="MONTH"),
        realistic_job(job_id="year-ok", job_min_salary=150000, job_max_salary=190000, job_salary_period="YEAR"),
        realistic_job(job_id="year-low", job_min_salary=70000, job_max_salary=90000, job_salary_period="YEAR"),
        realistic_job(job_id="week-unmapped", job_min_salary=500, job_max_salary=900, job_salary_period="WEEK"),
        realistic_job(job_id="undisclosed"),
    ]

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=ok_envelope(jobs))

    with patch.object(httpx, "AsyncClient", lambda *a, **kw: client_with_handler(handler)):
        postings = await search(query="x", api_key="test-key")

    kept = apply_post_fetch_filters(postings, {"min_salary_usd": _FLOOR})

    # WEEK/DAY have no mapping in the adapter or the DB constraint, so those
    # postings carry no period and the floor is not applied to them.
    assert [p["source_external_id"] for p in kept] == [
        "hourly-ok", "monthly-ok", "year-ok", "week-unmapped", "undisclosed",
    ]


class TestFailOpenIsVisible:
    _LOGGER = "app.services.discovery.discovery_post_fetch_filters"

    def test_one_line_per_call_with_count_source_and_periods(self, caplog: pytest.LogCaptureFixture) -> None:
        source_id = uuid.uuid4()
        postings = [
            _posting(salary_min=50, salary_period=None),
            _posting(salary_min=60, salary_period="weekly"),
            _posting(salary_min=70, salary_period="weekly"),
            _posting(salary_min=200_000),
            _posting(salary_min=None, salary_period=None),
            _posting(salary_min=10, salary_period=SalaryPeriod.ANNUAL),
        ]
        with caplog.at_level(logging.INFO, logger=self._LOGGER):
            kept = apply_post_fetch_filters(postings, {"min_salary_usd": _FLOOR}, source_id=source_id)

        lines = [r for r in caplog.records if r.name == self._LOGGER]
        assert len(kept) == 5
        assert len(lines) == 1
        message = lines[0].getMessage()
        assert "salary floor skipped for 3 of 6 postings (unknown period)" in message
        assert str(source_id) in message
        assert "['missing', 'unrecognised']" in message
        assert "weekly" not in message

    def test_silent_when_every_period_is_usable(self, caplog: pytest.LogCaptureFixture) -> None:
        with caplog.at_level(logging.INFO, logger=self._LOGGER):
            apply_post_fetch_filters([_posting(salary_min=150_000)], {"min_salary_usd": _FLOOR})
        assert caplog.records == []

    @pytest.mark.parametrize("period", [SalaryPeriod.HOURLY, SalaryPeriod.MONTHLY, SalaryPeriod.ANNUAL, None, "weekly", ["hourly"]])
    @pytest.mark.parametrize("amount", [0, -1, math.nan, math.inf, True, "60", Decimal("sNaN")])
    def test_silent_when_the_amount_is_unusable(
        self, caplog: pytest.LogCaptureFixture, period: str, amount: object,
    ) -> None:
        with caplog.at_level(logging.INFO, logger=self._LOGGER):
            kept = apply_post_fetch_filters([_posting(salary_min=amount, salary_period=period)], {"min_salary_usd": _FLOOR})
        assert len(kept) == 1
        assert caplog.records == []

    @pytest.mark.parametrize(
        ("period", "label"),
        [(None, "missing"), ("weekly", "unrecognised"), (["hourly"], "unrecognised"), ({"a": 1}, "unrecognised")],
    )
    def test_counted_when_the_amount_is_valid_and_only_the_period_is_unusable(
        self, caplog: pytest.LogCaptureFixture, period: object, label: str,
    ) -> None:
        with caplog.at_level(logging.INFO, logger=self._LOGGER):
            kept = apply_post_fetch_filters([_posting(salary_min=60, salary_period=period)], {"min_salary_usd": _FLOOR})
        assert len(kept) == 1
        assert "skipped for 1 of 1 postings" in caplog.text
        assert f"['{label}']" in caplog.text

    def test_non_dollar_skips_are_counted_by_currency_in_their_own_line(
        self, caplog: pytest.LogCaptureFixture,
    ) -> None:
        source_id = uuid.uuid4()
        postings = [
            _posting(salary_min=50_000, salary_currency="GBP"),
            _posting(salary_min=60_000, salary_currency="GBP"),
            _posting(salary_min=70_000, salary_currency=None),
            _posting(salary_min=80_000, salary_currency="<script>"),
            _posting(salary_min=10, salary_currency="CAD", salary_period=None),
            _posting(salary_min=None, salary_currency="AUD"),
            _posting(salary_min=10, salary_currency="USD"),
        ]
        with caplog.at_level(logging.INFO, logger=self._LOGGER):
            kept = apply_post_fetch_filters(postings, {"min_salary_usd": _FLOOR}, source_id=source_id)

        assert len(kept) == 6
        lines = [r.getMessage() for r in caplog.records if r.name == self._LOGGER]
        assert lines == [
            f"salary floor skipped for 5 of 7 postings (not a USD salary) source={source_id} "
            "currencies=['CAD', 'GBP', 'missing', 'unrecognised']",
        ]
        assert "script" not in lines[0]

    def test_silent_when_no_floor_is_configured(self, caplog: pytest.LogCaptureFixture) -> None:
        with caplog.at_level(logging.INFO, logger=self._LOGGER):
            apply_post_fetch_filters([_posting(salary_min=50, salary_period=None)], {})
        assert caplog.records == []
