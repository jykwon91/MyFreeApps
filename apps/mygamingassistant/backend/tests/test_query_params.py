"""Query-value parsers behind the lineup list and zone-density routes."""
from __future__ import annotations

import pytest

from app.services.game.invalid_side_filter_error import InvalidSideFilterError
from app.services.game.query_params import parse_side_filter, parse_slug_csv


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (None, []),
        ("", []),
        (" , ,", []),
        ("smoke", ["smoke"]),
        ("smoke, flash,,molly ", ["smoke", "flash", "molly"]),
    ],
)
def test_parse_slug_csv(raw, expected):
    assert parse_slug_csv(raw) == expected


@pytest.mark.parametrize(
    ("side", "expected"),
    [(None, None), ("", None), ("any", None), ("side_a", "side_a"), ("side_b", "side_b")],
)
def test_parse_side_filter_accepts_known_values(side, expected):
    assert parse_side_filter(side) == expected


def test_parse_side_filter_rejects_anything_else():
    with pytest.raises(InvalidSideFilterError, match="side must be side_a, side_b, or any"):
        parse_side_filter("bogus")
