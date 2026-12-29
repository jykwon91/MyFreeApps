"""Unit tests for the discovery post-fetch filter.

Pure function — no DB, no HTTP. Verifies the operator's
``min_salary_usd`` and ``excluded_keywords`` filters drop the right
postings before they're upserted into ``discovered_jobs``.
"""
from __future__ import annotations

from app.core.enums import SalaryPeriod
from app.services.discovery.discovery_post_fetch_filters import apply_post_fetch_filters


def _posting(**overrides):
    base = {
        "title": "Senior Software Engineer",
        "company_name": "Acme",
        "description": "We're looking for a senior engineer.",
        "source_publisher": "LinkedIn",
        "salary_min": None,
        "salary_period": SalaryPeriod.ANNUAL,
        "salary_currency": "USD",
    }
    base.update(overrides)
    return base


def test_no_config_keeps_everything() -> None:
    postings = [_posting(), _posting(title="Junior Dev"), _posting(salary_min=50000)]
    assert apply_post_fetch_filters(postings, {}) == postings


def test_min_salary_drops_below_floor() -> None:
    postings = [
        _posting(salary_min=80000),
        _posting(salary_min=150000),
        _posting(salary_min=200000),
    ]
    result = apply_post_fetch_filters(postings, {"min_salary_usd": 150000})
    assert len(result) == 2
    assert {p["salary_min"] for p in result} == {150000, 200000}


def test_min_salary_keeps_unknown_salary() -> None:
    """A posting with salary_min=None should NOT be dropped — we don't
    know the salary, so we don't punish the listing for the source not
    disclosing."""
    postings = [_posting(salary_min=None), _posting(salary_min=50000)]
    result = apply_post_fetch_filters(postings, {"min_salary_usd": 100000})
    assert len(result) == 1
    assert result[0]["salary_min"] is None


def test_excluded_keyword_matches_title() -> None:
    postings = [_posting(title="Junior Software Engineer"), _posting(title="Senior")]
    result = apply_post_fetch_filters(postings, {"excluded_keywords": ["junior"]})
    assert len(result) == 1
    assert result[0]["title"] == "Senior"


def test_excluded_keyword_matches_company() -> None:
    postings = [
        _posting(company_name="Lockheed Martin"),
        _posting(company_name="Stripe"),
    ]
    result = apply_post_fetch_filters(
        postings, {"excluded_keywords": ["lockheed"]},
    )
    assert len(result) == 1
    assert result[0]["company_name"] == "Stripe"


def test_excluded_keyword_matches_description() -> None:
    postings = [
        _posting(description="Top secret defense clearance required"),
        _posting(description="Build cool product features"),
    ]
    result = apply_post_fetch_filters(
        postings, {"excluded_keywords": ["defense"]},
    )
    assert len(result) == 1
    assert "defense" not in result[0]["description"].lower()


def test_excluded_keywords_case_insensitive() -> None:
    postings = [_posting(company_name="LOCKHEED MARTIN")]
    result = apply_post_fetch_filters(
        postings, {"excluded_keywords": ["lockheed"]},
    )
    assert result == []


def test_excluded_keywords_empty_strings_ignored() -> None:
    """Whitespace-only entries shouldn't accidentally match every posting."""
    postings = [_posting(), _posting(title="Junior")]
    result = apply_post_fetch_filters(
        postings, {"excluded_keywords": ["  ", "", "junior"]},
    )
    assert len(result) == 1


def test_combined_min_salary_and_excluded_keywords() -> None:
    postings = [
        _posting(title="Junior Eng", salary_min=200000),  # excluded word
        _posting(title="Senior Eng", salary_min=80000),  # below floor
        _posting(title="Senior Eng", salary_min=200000),  # KEEP
        _posting(title="Senior Eng", salary_min=None),  # unknown salary, KEEP
        _posting(title="Senior Eng", company_name="Lockheed Martin"),  # excluded
    ]
    result = apply_post_fetch_filters(
        postings,
        {"min_salary_usd": 150000, "excluded_keywords": ["junior", "lockheed"]},
    )
    assert len(result) == 2
    titles_companies = [(p["title"], p["company_name"]) for p in result]
    assert ("Senior Eng", "Acme") in titles_companies
    # Both kept rows have title "Senior Eng" — distinguish by salary
    salaries = sorted(
        (p["salary_min"] for p in result),
        key=lambda v: (v is None, v),
    )
    assert salaries == [200000, None]


def test_min_salary_invalid_raw_falls_back_to_no_filter() -> None:
    """If min_salary_usd is a non-numeric value, treat as not configured
    rather than crashing."""
    postings = [_posting(salary_min=10000)]
    result = apply_post_fetch_filters(
        postings, {"min_salary_usd": "not a number"},
    )
    assert len(result) == 1


# ===========================================================================
# Greenhouse / Lever excluded_keywords integration (tech debt 2026-05-11)
# ===========================================================================


def _greenhouse_posting(**overrides):
    """Greenhouse posting shape — no salary fields."""
    base = {
        "source": "greenhouse",
        "source_external_id": "gh-123",
        "source_publisher": "Greenhouse",
        "title": "Senior Software Engineer",
        "company_name": "Stripe",
        "description": "We are looking for a strong engineer.",
        "salary_min": None,
        "salary_max": None,
    }
    base.update(overrides)
    return base


def test_greenhouse_excluded_keywords_drops_matching_posting() -> None:
    """excluded_keywords filter works for Greenhouse postings (same code path)."""
    postings = [
        _greenhouse_posting(title="Junior Software Engineer"),
        _greenhouse_posting(title="Senior Software Engineer"),
    ]
    result = apply_post_fetch_filters(postings, {"excluded_keywords": ["junior"]})
    assert len(result) == 1
    assert result[0]["title"] == "Senior Software Engineer"


def test_greenhouse_excluded_keywords_matches_company_name() -> None:
    """Company name is checked even for Greenhouse postings."""
    postings = [
        _greenhouse_posting(company_name="Palantir"),
        _greenhouse_posting(company_name="Stripe"),
    ]
    result = apply_post_fetch_filters(
        postings, {"excluded_keywords": ["palantir"]},
    )
    assert len(result) == 1
    assert result[0]["company_name"] == "Stripe"


def test_greenhouse_no_excluded_keywords_passes_all() -> None:
    """Greenhouse postings with no filter set are all kept."""
    postings = [_greenhouse_posting(), _greenhouse_posting(title="Intern")]
    result = apply_post_fetch_filters(postings, {"board_token": "stripe"})
    assert len(result) == 2


def _lever_posting(**overrides):
    """Lever posting shape — no salary fields."""
    base = {
        "source": "lever",
        "source_external_id": "lv-456",
        "source_publisher": "Lever",
        "title": "Backend Engineer",
        "company_name": "OpenAI",
        "description": "Looking for a backend engineer.",
        "salary_min": None,
        "salary_max": None,
    }
    base.update(overrides)
    return base


def test_lever_excluded_keywords_drops_matching_posting() -> None:
    """excluded_keywords filter works for Lever postings (same code path)."""
    postings = [
        _lever_posting(title="Intern Backend Engineer"),
        _lever_posting(title="Backend Engineer"),
    ]
    result = apply_post_fetch_filters(postings, {"excluded_keywords": ["intern"]})
    assert len(result) == 1
    assert result[0]["title"] == "Backend Engineer"
