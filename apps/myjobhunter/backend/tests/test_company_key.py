"""One key for the ways a company gets written."""
from __future__ import annotations

import pytest

from app.core.company_key import company_key


@pytest.mark.parametrize(
    "name",
    [
        "Acme", "  ACME  ", "Acme, Inc.", "Acme Inc", "Acme LLC", "Acme L.L.C.", "Acme Ltd.",
        "Acme Corp.", "Acme Co.", "Acme GmbH", "The Acme Co., Ltd.", "The Acme",
    ],
)
def test_suffixes_punctuation_and_the_are_ignored(name: str) -> None:
    assert company_key(name) == "acme"


@pytest.mark.parametrize(
    ("name", "key"),
    [
        ("Acme Labs", "acme labs"),
        ("Coca-Cola", "coca cola"),
        ("AT&T", "at t"),
        ("Macy's", "macys"),
        # Suffixes and "The" only count at the ends.
        ("Inc Magazine", "inc magazine"),
        ("Over The Top", "over the top"),
        ("Cisco", "cisco"),
        # Never stripped to nothing.
        ("Co", "co"),
        ("The Co", "co"),
        ("The", "the"),
        ("Société Générale", "société générale"),
        ("", ""),
        ("--- !", ""),
    ],
)
def test_keys(name: str, key: str) -> None:
    assert company_key(name) == key
