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
    ("12A Elm St, TX 78701", "TX 78701"),
    ("12-14 Elm St, TX 78701", "TX 78701"),
    ("Unit 2, 12-14 Elm St, TX", "TX"),
    ("N123W456 Elm Rd, WI 53005", "WI 53005"),
    ("PO Box 12, TX 78701", "TX 78701"),
    ("Hwy 12 N, TX 78654", "TX 78654"),
    ("Apt 4 12 Elm St, TX 78701", "TX 78701"),
    ("12 Elm St; Austin; TX 78701", "Austin, TX 78701"),
    ("Unit 2, Elm St, TX", "Elm St, TX"),
    ("#12 Elm St, TX 78701", "TX 78701"),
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
    ("100 Test St Testville TX 78701", ["100 Test St Testville TX 78701", "100 Test St"]),
    ("12 Elm St, TX 78701", ["12 Elm St"]),
    ("12 Elm St, Texas", ["12 Elm St"]),
    ("Apt 4, 12 Elm St, TX 78701", ["12 Elm St"]),
    ("Unit 2, 12 Elm St", ["12 Elm St"]),
    ("45, Main St, Austin, TX", ["45 Main St"]),
    ("12 Elm St Apt 4, Austin, TX", ["12 Elm St Apt 4", "12 Elm St"]),
    ("12 Elm St #4, Austin, TX", ["12 Elm St #4", "12 Elm St"]),
    ("12 Elm St Ste 4 Austin TX 78701", ["12 Elm St Ste 4 Austin TX 78701", "12 Elm St"]),
    ("12A Elm St, TX 78701", ["12A Elm St"]),
    ("Apt 4, 12A Elm St, Austin, TX", ["12A Elm St"]),
    ("Unit 2, 12-14 Elm St, Austin, TX", ["12-14 Elm St"]),
    ("Apt 3, N123W456 Elm Rd, Brookfield, WI", ["N123W456 Elm Rd"]),
    ("Building C, 12\u00bd Elm St, Austin, TX", ["12\u00bd Elm St"]),
    ("#12 Elm St, Austin, TX", ["#12 Elm St", "12 Elm St"]),
    ("PO Box 12, TX 78701", ["PO Box 12"]),
    ("Hwy 12 N, TX 78654", ["Hwy 12 N"]),
    ("12 Elm St Austin, TX 78701", ["12 Elm St Austin", "12 Elm St"]),
    ("Apt 4 12 Elm St, Austin, TX", ["Apt 4 12 Elm St", "12 Elm St"]),
    ("12 Elm St; Austin; TX 78701", ["12 Elm St"]),
    ("12 Elm St\nAustin, TX", ["12 Elm St"]),
    ("Unit 4, 12 Elm St, 2nd Floor, Austin, TX", ["12 Elm St"]),
    ("Unit 2, Elm St, TX", ["Elm St"]),
    ("TBD", []),
    ("Apt 4", []),
    ("St, Austin, TX", []),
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
