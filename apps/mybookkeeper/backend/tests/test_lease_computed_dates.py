"""A computed day count reads the same dates a lease's start and end are read from."""
from __future__ import annotations

import datetime as _dt

import pytest

from app.services.leases.computed import ComputedExprError, evaluate

_EXPR = "(MOVE-OUT DATE - MOVE-IN DATE).days"
_TODAY = _dt.date(2026, 1, 1)


def test_a_spelled_out_date_counts_like_an_iso_one() -> None:
    spelled = evaluate(_EXPR, {"MOVE-OUT DATE": "May 31, 2026", "MOVE-IN DATE": "May 1, 2026"}, today=_TODAY)
    iso = evaluate(_EXPR, {"MOVE-OUT DATE": "2026-05-31", "MOVE-IN DATE": "2026-05-01"}, today=_TODAY)

    assert spelled == iso == "30"


def test_an_ambiguous_date_is_refused_not_guessed() -> None:
    with pytest.raises(ComputedExprError, match="05/01/2026"):
        evaluate(_EXPR, {"MOVE-OUT DATE": "2026-05-31", "MOVE-IN DATE": "05/01/2026"}, today=_TODAY)
