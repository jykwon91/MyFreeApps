"""``parse_lease_date``: one reading per accepted form, ``None`` for the rest."""
from __future__ import annotations

import datetime as _dt
import calendar
import importlib

import pytest

from app.services.leases._lease_helpers import (
    UnreadableLeaseDateError,
    _check_dates_readable,
    _denormalise_dates,
)
from app.services.leases import lease_date_text
from app.services.leases.lease_date_text import parse_lease_date

_MAY_1 = _dt.date(2026, 5, 1)


@pytest.mark.parametrize("text", [
    "2026-05-01",
    " 2026-05-01 ",
    "May 1, 2026",
    "May 1 2026",
    "may 1st, 2026",
    "MAY 01, 2026",
    "1 May 2026",
    "1st of May, 2026",
    "May. 1, 2026",
])
def test_a_text_with_one_reading_parses(text: str) -> None:
    assert parse_lease_date(text) == _MAY_1


def test_sept_and_full_month_names_parse() -> None:
    assert parse_lease_date("Sept 3, 2026") == _dt.date(2026, 9, 3)
    assert parse_lease_date("December 31, 2026") == _dt.date(2026, 12, 31)


@pytest.mark.parametrize("text", [
    "05/01/2026",
    "1/5/2026",
    "5-1-2026",
    "May 2026",
    "May 1",
    "soon",
    "",
    "Febtober 1, 2026",
    "February 30, 2026",
    "May 1, 26",
    "1 May 2026 (approx)",
    "Lease starts May 1, 2026",
    "May 1, 2026 and then some",
])
def test_an_ambiguous_or_unreadable_text_is_none(text: str) -> None:
    assert parse_lease_date(text) is None


def test_a_date_object_passes_and_other_types_do_not() -> None:
    assert parse_lease_date(_MAY_1) == _MAY_1
    assert parse_lease_date(_dt.datetime(2026, 5, 1, 9, 0)) is None
    assert parse_lease_date(20260501) is None
    assert parse_lease_date(None) is None


def test_denormalise_reads_a_spelled_out_move_in_date() -> None:
    starts, ends = _denormalise_dates({"MOVE-IN DATE": "May 1, 2026", "MOVE-OUT DATE": "2026-12-31"})
    assert (starts, ends) == (_MAY_1, _dt.date(2026, 12, 31))


_GERMAN_MONTHS = ["", "Januar", "Februar", "Marz", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"]


def test_the_months_do_not_follow_the_server_locale(monkeypatch: pytest.MonkeyPatch) -> None:
    # What ``calendar`` returns under LC_TIME=de_DE, without needing that locale installed.
    monkeypatch.setattr(calendar, "month_name", _GERMAN_MONTHS)
    monkeypatch.setattr(calendar, "month_abbr", [m[:3] for m in _GERMAN_MONTHS])
    try:
        # The month names are built when the module loads, so load it again under the German names.
        reloaded = importlib.reload(lease_date_text)
        assert reloaded.parse_lease_date("May 1, 2026") == _MAY_1
        assert reloaded.parse_lease_date("Mai 1, 2026") is None
    finally:
        monkeypatch.undo()
        importlib.reload(lease_date_text)


def test_a_blank_date_is_allowed() -> None:
    _check_dates_readable({"MOVE-IN DATE": " ", "MOVE-OUT DATE": "\t"})
    _check_dates_readable({"MOVE-IN DATE": "2026-05-01", "MOVE-OUT DATE": ""})
    _check_dates_readable({"TENANT NAME": "Sam"})


@pytest.mark.parametrize("key", ["MOVE-IN DATE", "MOVE_OUT_DATE"])
def test_a_filled_in_date_that_names_no_day_is_refused(key: str) -> None:
    with pytest.raises(UnreadableLeaseDateError, match=key) as refused:
        _check_dates_readable({key: "05/01/2026"})
    assert refused.value.keys == [key]
