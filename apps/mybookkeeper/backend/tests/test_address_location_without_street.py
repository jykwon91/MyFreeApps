import pytest

from app.core.address_utils import location_without_street


@pytest.mark.parametrize(("address", "expected"), [
    ("12 Elm St, Austin, TX 78701", "Austin, TX 78701"),
    ("Unit 2, 100 Test St, Testville, TX 78701", "Testville, TX 78701"),
    ("Unit 2, 100 Test St, Testville, TX", "Testville, TX"),
    ("Unit 2, 100 Test St, Testville TX 78701", "Testville TX 78701"),
    ("12 Elm St, Austin", "Austin"),
    ("12 Elm St Austin TX 78701", "TX 78701"),
    ("12 Elm St", None),
    ("12 Elm St,", None),
    ("", None),
    (None, None),
])
def test_street_never_survives(address: str | None, expected: str | None) -> None:
    assert location_without_street(address) == expected
