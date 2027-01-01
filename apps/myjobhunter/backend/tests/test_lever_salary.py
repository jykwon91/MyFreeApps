"""Lever ``salaryRange`` -> discovered-job salary fields.

The fixture postings are real Lever postings (trimmed to id, title and
``salaryRange``; the minimum-only case has no real example and is built inline).
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from app.services.discovery.discovery_post_fetch_filters import apply_post_fetch_filters
from app.services.discovery.sources.lever import _normalize
from app.services.discovery.sources.lever_salary import lever_salary_fields

_POSTINGS = {
    p["text"]: p
    for p in json.loads((Path(__file__).parent / "fixtures" / "lever_salary_range_postings.json").read_text())
}


def _fields(title: str) -> dict[str, Any]:
    return lever_salary_fields(_POSTINGS[title])


def test_yearly_usd_range_maps_as_stated() -> None:
    assert _fields("Business Development Representative") == {
        "salary_min": 80000.0, "salary_max": 95000.0, "salary_currency": "USD", "salary_period": "annual",
    }


def test_hourly_range_keeps_its_cents_and_period() -> None:
    assert _fields("Global Operations Specialist") == {
        "salary_min": 24.5, "salary_max": 29.0, "salary_currency": "USD", "salary_period": "hourly",
    }


@pytest.mark.parametrize(
    ("title", "currency", "low", "high"),
    [
        ("Platform Engineer", "CAD", 107800.0, 128300.0),
        ("Senior Financial Crime Manager, UK", "GBP", 50000.0, 80000.0),
        ("Financial Crimes Analyst (Global), Malta", "EUR", 35000.0, 40000.0),
    ],
)
def test_non_usd_range_keeps_its_own_currency_unconverted(title: str, currency: str, low: float, high: float) -> None:
    fields = _fields(title)
    assert (fields["salary_currency"], fields["salary_min"], fields["salary_max"]) == (currency, low, high)
    assert fields["salary_period"] == "annual"


def test_posting_without_salary_range_has_no_salary() -> None:
    posting = _POSTINGS["Senior / Lead Analyst, Customer Insights"]
    assert "salaryRange" not in posting
    assert lever_salary_fields(posting) == {
        "salary_min": None, "salary_max": None, "salary_currency": None, "salary_period": None,
    }


def test_bi_week_interval_is_not_mapped() -> None:
    """Real posting: titled "$22/hr", fed as bi-week-salary 22-22. No column value fits, so none is invented."""
    assert _fields("Warehouse Team Member, $22/hr") == {
        "salary_min": None, "salary_max": None, "salary_currency": None, "salary_period": None,
    }


def test_monthly_interval_maps_to_monthly() -> None:
    posting = {"salaryRange": {"min": 4000, "max": 5000, "currency": "EUR", "interval": "per-month-salary"}}
    assert lever_salary_fields(posting)["salary_period"] == "monthly"


def test_minimum_only_range_keeps_the_minimum_and_no_maximum() -> None:
    posting = {"salaryRange": {"min": 90000, "currency": "USD", "interval": "per-year-salary"}}
    assert lever_salary_fields(posting) == {
        "salary_min": 90000.0, "salary_max": None, "salary_currency": "USD", "salary_period": "annual",
    }


@pytest.mark.parametrize(
    "salary_range",
    [
        {"min": 80000, "max": 95000, "currency": "USD"},
        {"min": 80000, "max": 95000, "currency": "USD", "interval": "one-time-bonus"},
        {"min": 80000, "max": 95000, "interval": "per-year-salary"},
        {"min": 80000, "max": 95000, "currency": "US$", "interval": "per-year-salary"},
        {"currency": "USD", "interval": "per-year-salary"},
        {"min": None, "max": None, "currency": "USD", "interval": "per-year-salary"},
        {"min": 0, "max": 0, "currency": "USD", "interval": "per-year-salary"},
        {"min": "80000", "max": "95000", "currency": "USD", "interval": "per-year-salary"},
        {"min": 95000, "max": 80000, "currency": "USD", "interval": "per-year-salary"},
        {"min": 1, "max": 10**12, "currency": "USD", "interval": "per-year-salary"},
        {"min": True, "max": 95000, "currency": "USD", "interval": "per-year-salary"},
        {"min": float("nan"), "max": float("inf"), "currency": "USD", "interval": "per-year-salary"},
        "80000-95000",
        None,
    ],
)
def test_range_that_cannot_be_stated_whole_maps_to_nothing(salary_range: object) -> None:
    assert lever_salary_fields({"salaryRange": salary_range}) == {
        "salary_min": None, "salary_max": None, "salary_currency": None, "salary_period": None,
    }


def test_normalized_posting_carries_the_salary_and_keeps_the_raw_payload() -> None:
    raw = _POSTINGS["Platform Engineer"]
    posting = _normalize(raw, company_name="Example")
    assert posting["salary_min"] == 107800.0
    assert posting["salary_currency"] == "CAD"
    assert posting["salary_period"] == "annual"
    assert posting["raw_payload"]["salaryRange"]["min"] == 107800


def test_salary_floor_applies_to_lever_postings_by_currency_and_period() -> None:
    """USD hourly 24.50 (~$51k/yr) is under a $100k floor; the CAD figure is not comparable and stays; USD $95k yearly is under too."""
    postings = [_normalize(_POSTINGS[title], company_name="Example") for title in (
        "Global Operations Specialist",
        "Platform Engineer",
        "Business Development Representative",
        "Senior / Lead Analyst, Customer Insights",
    )]
    kept = apply_post_fetch_filters(postings, {"min_salary_usd": 100000})
    assert [p["title"] for p in kept] == ["Platform Engineer", "Senior / Lead Analyst, Customer Insights"]
