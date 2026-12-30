import pytest

from app.core.address_utils import location_without_street, street_parts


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
    (None, []),
])
def test_street_parts_never_hold_the_city_or_state(address: str | None, expected: list[str]) -> None:
    assert street_parts(address) == expected
