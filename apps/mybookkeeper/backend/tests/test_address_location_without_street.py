import pytest

from app.core.address_utils import address_regex, location_without_street, normalized_address, street_parts


@pytest.mark.parametrize(("address", "expected"), [
    ("12 Elm St, Austin, TX 78701", "Austin, TX 78701"),
    ("Unit 2, 100 Test St, Testville, TX 78701", "Testville, TX 78701"),
    ("Unit 2, 100 Test St, Testville, TX", "Testville, TX"),
    ("Unit 2, 100 Test St, Testville TX 78701", "Testville TX 78701"),
    ("12 Elm St, Austin", "Austin"),
    ("12 Elm St Austin TX 78701", "TX 78701"),
    ("Unit 2, 12 Elm St, Austin, TX 78701, USA", "Austin, TX 78701"),
    ("12 Elm St, Austin, Texas 78701", "Austin, Texas 78701"),
    ("12 Elm St, Austin, TX 78701, United States", "Austin, TX 78701"),
    ("12 Elm St Austin Texas 78701", "Texas 78701"),
    ("12 Elm St, TX 78701", "TX 78701"),
    ("12 Elm St, Texas", "Texas"),
    ("Apt 4, 12 Elm St, TX 78701", "TX 78701"),
    ("Unit 2, 12 Elm St", None),
    ("45, Main St, Austin, TX 78701", "Austin, TX 78701"),
    ("Austin, TX 78701", "Austin, TX 78701"),
    ("12 Elm St", None),
    ("12 Elm St,", None),
    ("", None),
    (None, None),
])
def test_street_never_survives(address: str | None, expected: str | None) -> None:
    assert location_without_street(address) == expected


@pytest.mark.parametrize(("address", "expected"), [
    ("Unit 2, 100 Test St, Testville, TX 78701", ["100 Test St"]),
    ("Test Plaza, Testville, TX 78701", ["Test Plaza"]),
    ("Austin, TX 78701", []),
    ("100 Test St, 200 Other Rd, Testville, TX", ["100 Test St", "200 Other Rd"]),
    ("100 Test St Testville TX 78701", ["100 Test St Testville TX 78701"]),
    ("12 Elm St, TX 78701", ["12 Elm St"]),
    ("12 Elm St, Texas", ["12 Elm St"]),
    ("Apt 4, 12 Elm St, TX 78701", ["12 Elm St"]),
    ("Unit 2, 12 Elm St", ["12 Elm St"]),
    ("45, Main St, Austin, TX", ["45 Main St"]),
    ("12 Elm St Apt 4, Austin, TX", ["12 Elm St Apt 4", "12 Elm St"]),
    ("12 Elm St #4, Austin, TX", ["12 Elm St #4", "12 Elm St"]),
    ("12 Elm St Ste 4 Austin TX 78701", ["12 Elm St Ste 4 Austin TX 78701", "12 Elm St"]),
    (".", []),
    ("  ", []),
    ("..., Austin, TX", []),
    (None, []),
])
def test_street_parts_never_hold_the_city_or_state(address: str | None, expected: list[str]) -> None:
    assert street_parts(address) == expected


@pytest.mark.parametrize("text", [".", "  ", "...", "45", "# 12", ""])
def test_text_with_no_letter_has_no_pattern(text: str) -> None:
    assert address_regex(text) is None


def test_suffix_spellings_normalize_alike() -> None:
    assert normalized_address("12 Elm Street.") == normalized_address("12  elm ST")
    assert normalized_address("12 Elm St") != normalized_address("12 Elm Ave")
