"""baseSalary / datePosted / jobLocationType from a schema.org JobPosting reach the fit scorer's facts."""
from __future__ import annotations

from datetime import datetime, timezone

import pytest

from app.mappers.posting_facts_mapper import extracted_jd_to_posting_facts
from app.services.extraction.jd_schema_org_facts import (
    SchemaSalary,
    parse_base_salary,
    parse_date_posted,
    parse_remote_type,
)
from app.services.extraction.jd_url_parser import from_schema_org
from app.services.job_analysis.analysis_prompt_input import format_posting_facts

# Shape from Google's JobPosting documentation (and what ATS pages publish).
_PAYLOAD = {
    "@type": "JobPosting",
    "title": "Backend Engineer",
    "description": "<p>Build APIs.</p>",
    "datePosted": "2026-05-10",
    "jobLocationType": "TELECOMMUTE",
    "hiringOrganization": {"@type": "Organization", "name": "Acme"},
    "baseSalary": {
        "@type": "MonetaryAmount",
        "currency": "gbp",
        "value": {"@type": "QuantitativeValue", "minValue": 40000, "maxValue": "55000", "unitText": "YEAR"},
    },
}


def test_a_published_posting_carries_salary_date_and_remote_into_the_facts() -> None:
    extracted = from_schema_org(_PAYLOAD, source_url="https://jobs.example.com/1")
    facts = extracted_jd_to_posting_facts(extracted)

    assert (facts.salary_min, facts.salary_max) == (40000.0, 55000.0)
    assert (facts.salary_currency, facts.salary_period) == ("GBP", "annual")
    assert facts.remote_type == "remote"
    assert facts.posted_at == datetime(2026, 5, 10, tzinfo=timezone.utc)

    shown = format_posting_facts(facts, today=datetime(2026, 5, 20, tzinfo=timezone.utc))
    assert "- Salary: 40,000 to 55,000 (currency: GBP, per: year)" in shown
    assert "- Remote type: remote" in shown
    assert "- Posted: 2026-05-10" in shown


def test_a_posting_without_them_leaves_the_facts_empty() -> None:
    extracted = from_schema_org({"title": "Engineer"}, source_url="https://jobs.example.com/2")
    facts = extracted_jd_to_posting_facts(extracted)

    assert (facts.salary_min, facts.salary_max, facts.salary_currency, facts.salary_period) == (None,) * 4
    assert facts.posted_at is None and facts.remote_type is None


@pytest.mark.parametrize(
    ("unit", "period"),
    [("YEAR", "annual"), ("month", "monthly"), ("HOUR", "hourly"), ("WEEK", "week"), ("DAY", "day"), ("FORTNIGHT", None)],
)
def test_unit_text_maps_to_a_period_and_weeks_and_days_are_kept(unit: str, period: str | None) -> None:
    salary = parse_base_salary({"currency": "USD", "value": {"value": 100, "unitText": unit}})
    assert salary == SchemaSalary(100.0, 100.0, "USD", period)


def test_a_bare_numeric_value_has_no_period_and_a_bad_currency_is_dropped() -> None:
    assert parse_base_salary({"currency": "US$", "value": 90000}) == SchemaSalary(90000.0, 90000.0, None, None)


@pytest.mark.parametrize("junk", [None, "competitive", 5, {"value": {"minValue": "n/a"}}, {"value": {"minValue": float("nan")}}])
def test_unreadable_salaries_give_nothing(junk: object) -> None:
    assert parse_base_salary(junk) == SchemaSalary()


def test_date_posted_forms() -> None:
    assert parse_date_posted("2026-05-10T14:30:00Z") == datetime(2026, 5, 10, 14, 30, tzinfo=timezone.utc)
    assert parse_date_posted("2026-05-10T14:30:00-07:00").utcoffset().total_seconds() == -7 * 3600
    assert parse_date_posted("last week") is None
    assert parse_date_posted(None) is None


def test_only_telecommute_means_remote() -> None:
    assert parse_remote_type("TELECOMMUTE") == "remote"
    assert parse_remote_type(["telecommute"]) == "remote"
    assert parse_remote_type("ONSITE") is None
    assert parse_remote_type(None) is None


def test_an_integer_too_large_for_a_float_is_unreadable_not_a_crash() -> None:
    huge = 10**400
    assert parse_base_salary({"currency": "USD", "value": {"minValue": huge, "unitText": "YEAR"}}) == SchemaSalary(
        None, None, "USD", "annual",
    )
    payload = {**_PAYLOAD, "baseSalary": {"currency": "USD", "value": {"minValue": huge, "maxValue": huge}}}
    extracted = from_schema_org(payload, source_url="https://jobs.example.com/3")
    assert (extracted.salary_min, extracted.salary_max) == (None, None)


def test_a_boolean_is_not_an_amount() -> None:
    assert parse_base_salary({"currency": "USD", "value": True}) == SchemaSalary(None, None, "USD", None)
    assert parse_base_salary({"value": {"minValue": True, "maxValue": False}}) == SchemaSalary()


@pytest.mark.parametrize(("text", "amount"), [("120,000", 120000.0), (" 1,200,000.50 ", 1200000.5), ("95000", 95000.0)])
def test_formatted_numeric_strings_are_read(text: str, amount: float) -> None:
    assert parse_base_salary({"currency": "USD", "value": {"minValue": text}}).minimum == amount
