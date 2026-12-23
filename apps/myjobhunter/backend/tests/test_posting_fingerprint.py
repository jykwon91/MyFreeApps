"""``posting_fingerprint``: which listings may be one posting (descriptions decide).

Every combination of the fingerprint's parts (company, title, location bucket)
and of the parts it ignores (source, description, external id).
"""
from __future__ import annotations

import pytest

from app.core.discovery_placeholders import PLACEHOLDER_COMPANY, PLACEHOLDER_TITLE
from app.core.posting_fingerprint import posting_fingerprint
from app.services.discovery.sources import greenhouse, jsearch, lever

_REMOTE = ("Nelnet", "Senior Software Engineer", "Lincoln, NE", "remote")


def _fp(company: str | None, title: str | None, location: str | None, remote_type: str | None) -> str | None:
    return posting_fingerprint(company, title, location, remote_type)


def _jsearch(job_id: str, publisher: str, **fields: object) -> dict:
    return jsearch._normalize({
        "job_id": job_id, "job_publisher": publisher, "employer_name": "Nelnet",
        "job_title": "Senior Software Engineer", "job_city": "Lincoln", "job_state": "NE",
        "job_country": "US", "job_is_remote": True, "job_description": f"posted on {publisher}",
        **fields,
    })


def _of(posting: dict) -> str | None:
    return _fp(posting["company_name"], posting["title"], posting["location"], posting["remote_type"])


def test_is_a_sha256_hex_digest() -> None:
    value = _fp(*_REMOTE)
    assert value is not None and len(value) == 64 and int(value, 16) >= 0


def test_same_company_title_and_source_with_different_ids_match() -> None:
    assert _of(_jsearch("a", "LinkedIn")) == _of(_jsearch("b", "LinkedIn"))


def test_same_company_and_title_from_different_publishers_match() -> None:
    """The measured case: one posting under seven JSearch publishers."""
    publishers = ("LinkedIn", "Indeed", "ZipRecruiter", "Glassdoor", "Nelnet Careers", "Built In", "Dice")
    hashes = {_of(_jsearch(f"id-{name}", name)) for name in publishers}
    assert len(hashes) == 1 and None not in hashes


def test_same_posting_from_different_sources_matches() -> None:
    board = greenhouse._normalize(
        {"id": 1, "title": "Senior Software Engineer", "location": {"name": "Remote - US"}},
        company_name="Nelnet, Inc.",
    )
    other_board = lever._normalize(
        {"id": "x", "text": "Senior Software Engineer", "categories": {"location": "Remote"}},
        company_name="Nelnet",
    )
    assert _of(board) == _of(other_board) == _of(_jsearch("a", "LinkedIn"))


def test_the_description_is_not_part_of_it() -> None:
    assert _of(_jsearch("a", "x", job_description="short")) == _of(_jsearch("b", "y", job_description="long " * 50))


def test_same_company_different_title_differs() -> None:
    assert _fp("Nelnet", "Senior Software Engineer", "Lincoln, NE", "onsite") != _fp(
        "Nelnet", "Staff Software Engineer", "Lincoln, NE", "onsite",
    )


def test_seniority_is_kept() -> None:
    assert _fp("Acme", "Software Engineer", None, "remote") != _fp("Acme", "Senior Software Engineer", None, "remote")


def test_different_company_same_title_differs() -> None:
    assert _fp(*_REMOTE) != _fp("Acme", "Senior Software Engineer", "Lincoln, NE", "remote")


def test_same_everything_in_another_city_differs() -> None:
    assert _fp("Acme", "Engineer", "Austin, TX", "onsite") != _fp("Acme", "Engineer", "Dallas, TX", "onsite")


def test_same_city_in_another_state_differs() -> None:
    assert _fp("Acme", "Engineer", "Portland, OR", "onsite") != _fp("Acme", "Engineer", "Portland, ME", "onsite")


def test_remote_and_on_site_differ() -> None:
    assert _fp("Acme", "Engineer", "Austin, TX", "remote") != _fp("Acme", "Engineer", "Austin, TX", "onsite")


def test_remote_in_another_country_differs() -> None:
    assert _fp("Acme", "Engineer", "Remote - Canada", "remote") != _fp("Acme", "Engineer", "Remote - US", "remote")
    assert _fp("Acme", "Engineer", "Remote, United Kingdom", "remote") != _fp("Acme", "Engineer", "Remote", "remote")


@pytest.mark.parametrize("location", ["Albuquerque, New Mexico", "Remote - New England", "Remote, New Mexico"])
def test_a_us_region_named_like_a_country_is_not_that_country(location: str) -> None:
    assert _fp("Acme", "Engineer", location, "remote") == _fp("Acme", "Engineer", "Remote - US", "remote")


@pytest.mark.parametrize("location", ["Remote", "Remote - US", "Lincoln, NE", "United States", None, "Anywhere"])
def test_a_remote_posting_ignores_the_listed_office(location: str | None) -> None:
    assert _fp("Nelnet", "Senior Software Engineer", location, "remote") == _fp(*_REMOTE)


@pytest.mark.parametrize("location", [
    "Austin, TX", "Austin, Texas", "Austin, TX, US", "Austin, Texas, United States", "austin, tx 78701",
    "Hybrid - Austin, TX", "Austin, TX (On-site)",
])
def test_location_spellings_of_one_city_match(location: str) -> None:
    assert _fp("Acme", "Engineer", location, "onsite") == _fp("Acme", "Engineer", "Austin, TX", "hybrid")


@pytest.mark.parametrize("title", [
    "senior software engineer", "SENIOR SOFTWARE ENGINEER", "Senior  Software\tEngineer", "Sr. Software Engineer",
    "Sr Software Engineer", "Senior Software Engineer (Remote)", "Remote Senior Software Engineer",
    "Senior Software Engineer - Remote", "Senior Software Engineer, Work From Home", "Senior Software-Engineer",
])
def test_case_punctuation_and_work_mode_variants_match(title: str) -> None:
    assert _fp("Nelnet", title, "Lincoln, NE", "remote") == _fp(*_REMOTE)


def test_a_remote_tag_in_the_title_makes_the_posting_remote() -> None:
    assert _fp("Nelnet", "Senior Software Engineer (Remote)", "Lincoln, NE", "unknown") == _fp(*_REMOTE)


def test_language_names_with_symbols_stay_distinct() -> None:
    assert len({_fp("Acme", f"{lang} Developer", None, "remote") for lang in ("C", "C++", "C#")}) == 3


@pytest.mark.parametrize("company", [
    "Nelnet, Inc.", "NELNET INC", "Nelnet LLC", "Nelnet Corp.", "The Nelnet Co.", "Nelnet Corporation",
    "Nelnet Company", "Nelnet Limited", "Nelnet plc", "Nelnet LLP", "Nelnet Corporation, Inc.",
])
def test_company_suffix_and_case_variants_match(company: str) -> None:
    assert _fp(company, "Senior Software Engineer", None, "remote") == _fp(*_REMOTE)


@pytest.mark.parametrize(("company", "title"), [
    (None, "Engineer"), ("", "Engineer"), ("   ", "Engineer"), ("!!!", "Engineer"), (PLACEHOLDER_COMPANY, "Engineer"),
    ("Acme", None), ("Acme", ""), ("Acme", "  "), ("Acme", "---"), ("Acme", PLACEHOLDER_TITLE), ("Acme", "Remote"),
    (None, None),
])
def test_a_blank_company_or_title_has_no_fingerprint(company: str | None, title: str | None) -> None:
    assert _fp(company, title, "Austin, TX", "onsite") is None


def test_placeholder_postings_from_an_adapter_have_no_fingerprint() -> None:
    assert _of(jsearch._normalize({"job_id": "x"})) is None


@pytest.mark.parametrize(("first", "second", "same"), [
    ("Software Engineer 2", "Software Engineer II", True),
    ("Software Engineer III", "Software Engineer 3", True),
    ("Software Engineer I", "Software Engineer", False),
    ("Frontend Engineer", "Front End Engineer", False),
    ("Sr. Frontend Engineer", "Senior Frontend Engineer", True),
])
def test_title_variants(first: str, second: str, same: bool) -> None:
    """Recorded decisions: Roman and Arabic levels are one level; a level and no level, and
    "Frontend" vs "Front End", stay apart (a missed merge costs a duplicate, a false one hides a job)."""
    assert (posting_fingerprint("Nelnet", first, "Lincoln, NE", "onsite")
            == posting_fingerprint("Nelnet", second, "Lincoln, NE", "onsite")) is same


@pytest.mark.parametrize("title", ["Remote Sensing Engineer", "Remote Pilot"])
def test_a_field_named_remote_does_not_make_the_posting_remote(title: str) -> None:
    on_site = posting_fingerprint("Maxar", title, "Westminster, CO", "onsite")
    assert on_site != posting_fingerprint("Maxar", title, "Remote", "remote")
    assert on_site != posting_fingerprint("Maxar", title.replace("Remote ", ""), "Westminster, CO", "onsite")


@pytest.mark.parametrize("country", [
    "Costa Rica", "Chile", "Peru", "South Africa", "Côte d'Ivoire", "Viet Nam", "South America",
    "Central America", "North America", "EU", "Toronto, ON", "Vancouver, British Columbia",
])
def test_remote_in_any_country_is_scoped_to_it(country: str) -> None:
    abroad = posting_fingerprint(*_REMOTE[:2], f"Remote - {country}", "remote")
    assert abroad != posting_fingerprint(*_REMOTE[:2], "Remote - US", "remote")
    if country not in ("Toronto, ON", "Vancouver, British Columbia"):
        assert abroad != posting_fingerprint(*_REMOTE[:2], "Remote - Canada", "remote")
    else:
        assert abroad == posting_fingerprint(*_REMOTE[:2], "Remote - Canada", "remote")


def test_remote_in_two_countries_is_its_own_scope() -> None:
    """"US or Canada" hires in both, so it is neither the US-only nor the Canada-only posting."""
    both = posting_fingerprint(*_REMOTE[:2], "Remote - US or Canada", "remote")
    assert both == posting_fingerprint(*_REMOTE[:2], "Remote (Canada / United States)", "remote")
    assert both not in {
        posting_fingerprint(*_REMOTE[:2], "Remote - US", "remote"),
        posting_fingerprint(*_REMOTE[:2], "Remote - Canada", "remote"),
    }


@pytest.mark.parametrize("location", ["Lebanon, PA", "Peru, IN", "Mexico, MO", "Jordan, MN"])
def test_a_us_town_named_like_a_country_is_in_the_us(location: str) -> None:
    assert posting_fingerprint(*_REMOTE[:2], f"Remote - {location}", "remote") == posting_fingerprint(*_REMOTE)


def test_a_company_named_only_by_a_suffix_word_keeps_it() -> None:
    assert posting_fingerprint("Company", "Engineer", "Austin, TX", "onsite") is not None
    assert posting_fingerprint("Company", "Engineer", "Austin, TX", "onsite") != posting_fingerprint(
        "Limited", "Engineer", "Austin, TX", "onsite",
    )
