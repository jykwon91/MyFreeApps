import pytest

from platform_shared.core.timezones import is_known_timezone


@pytest.mark.parametrize("name", ["America/Chicago", "Europe/London", "Asia/Kolkata", "UTC"])
def test_an_iana_name_is_known(name: str) -> None:
    assert is_known_timezone(name)


@pytest.mark.parametrize("name", ["", "America", "america/chicago", "Not/AZone", "../etc/passwd", "CDT"])
def test_anything_else_is_not(name: str) -> None:
    assert not is_known_timezone(name)
