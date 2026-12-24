"""Tests for the rent-receipt period defaulting.

The receipt period used to default to the whole calendar month of the
payment regardless of the lease, so a move-out month overstated coverage
("Aug 1 – Aug 31" for a tenant whose term ended Aug 9). These cover the
clipping that fixes that, plus the lease-selection it depends on.

Repository calls are patched — no DB connection required.
"""
from __future__ import annotations

import uuid
from datetime import date, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from app.services.leases.receipt_formatting import (
    clamp_period_to_term,
    format_period_long,
    format_period_short,
)
from app.services.leases.receipt_period_resolver import resolve_lease_and_period


_CREATED = datetime(2026, 1, 1)


def _lease(
    starts_on: date | None,
    ends_on: date | None,
    lease_id: uuid.UUID | None = None,
) -> SimpleNamespace:
    return SimpleNamespace(
        id=lease_id or uuid.uuid4(), starts_on=starts_on, ends_on=ends_on,
        status="active", created_at=_CREATED, ended_at=None,
    )


# ---------------------------------------------------------------------------
# clamp_period_to_term — pure
# ---------------------------------------------------------------------------

def test_clamps_end_to_move_out_date() -> None:
    """The reported bug: term ends mid-month, receipt claimed the whole month."""
    start, end = clamp_period_to_term(
        date(2026, 8, 1),
        date(2026, 8, 31),
        term_start=date(2026, 5, 3),
        term_end=date(2026, 8, 9),
    )
    assert (start, end) == (date(2026, 8, 1), date(2026, 8, 9))


def test_clamps_start_to_move_in_date() -> None:
    start, end = clamp_period_to_term(
        date(2026, 8, 1),
        date(2026, 8, 31),
        term_start=date(2026, 8, 15),
        term_end=date(2027, 2, 14),
    )
    assert (start, end) == (date(2026, 8, 15), date(2026, 8, 31))


def test_leaves_period_alone_when_term_spans_the_whole_month() -> None:
    start, end = clamp_period_to_term(
        date(2026, 8, 1),
        date(2026, 8, 31),
        term_start=date(2026, 5, 3),
        term_end=date(2026, 11, 10),
    )
    assert (start, end) == (date(2026, 8, 1), date(2026, 8, 31))


def test_term_end_on_the_last_day_of_the_month_is_inclusive() -> None:
    """Terms are inclusive on both ends — Aug 31 still covers Aug 31."""
    start, end = clamp_period_to_term(
        date(2026, 8, 1),
        date(2026, 8, 31),
        term_start=date(2026, 8, 1),
        term_end=date(2026, 8, 31),
    )
    assert (start, end) == (date(2026, 8, 1), date(2026, 8, 31))


@pytest.mark.parametrize(
    ("term_start", "term_end"),
    [
        (None, date(2026, 8, 9)),
        (date(2026, 8, 15), None),
        (None, None),
    ],
)
def test_open_ended_bounds_do_not_clip(
    term_start: date | None, term_end: date | None,
) -> None:
    start, end = clamp_period_to_term(
        date(2026, 8, 1), date(2026, 8, 31),
        term_start=term_start, term_end=term_end,
    )
    expected_start = term_start or date(2026, 8, 1)
    expected_end = term_end or date(2026, 8, 31)
    assert (start, end) == (expected_start, expected_end)


def test_non_overlapping_term_returns_the_period_unchanged() -> None:
    """A payment dated outside the lease must not produce an inverted range."""
    start, end = clamp_period_to_term(
        date(2026, 9, 1),
        date(2026, 9, 30),
        term_start=date(2026, 5, 3),
        term_end=date(2026, 8, 9),
    )
    assert (start, end) == (date(2026, 9, 1), date(2026, 9, 30))


# ---------------------------------------------------------------------------
# resolve_lease_and_period — orchestration
# ---------------------------------------------------------------------------

_IDS = {
    "user_id": uuid.uuid4(),
    "organization_id": uuid.uuid4(),
    "applicant_id": uuid.uuid4(),
}


_SAME = object()


async def _resolve(covering, newest=None, schedules=(), tomorrow=_SAME, **overrides):
    """Resolve with the tenant holding every lease passed in; dates pick among them."""
    leases = [lease for lease in (covering, newest, covering if tomorrow is _SAME else tomorrow) if lease]
    with patch(
        "app.services.leases.receipt_period_resolver.signed_lease_repo",
    ) as repo, patch(
        "app.services.leases.receipt_period_resolver.rent_schedule_repo",
    ) as rent_repo:
        rent_repo.list_for_applicant = AsyncMock(return_value=list(schedules))
        repo.list_for_applicant = AsyncMock(return_value=list({lease.id: lease for lease in leases}.values()))
        result = await resolve_lease_and_period(
            AsyncMock(),
            **_IDS,
            txn_date=overrides.pop("txn_date", date(2026, 8, 5)),
            **overrides,
        )
    return result


@pytest.mark.asyncio
async def test_default_period_is_clipped_to_the_covering_lease() -> None:
    lease = _lease(date(2026, 5, 3), date(2026, 8, 9))
    lease_id, start, end = await _resolve(lease)
    assert lease_id == lease.id
    assert (start, end) == (date(2026, 8, 1), date(2026, 8, 9))


@pytest.mark.asyncio
async def test_explicit_period_from_the_host_is_never_clipped() -> None:
    """The host may deliberately issue a receipt outside the lease term."""
    lease = _lease(date(2026, 5, 3), date(2026, 8, 9))
    lease_id, start, end = await _resolve(
        lease,
        period_start_date=date(2026, 8, 1),
        period_end_date=date(2026, 8, 31),
    )
    assert lease_id == lease.id
    assert (start, end) == (date(2026, 8, 1), date(2026, 8, 31))


@pytest.mark.asyncio
async def test_falls_back_to_the_newest_lease_when_none_covers_the_date() -> None:
    newest = _lease(date(2026, 9, 1), date(2027, 2, 28))
    lease_id, start, end = await _resolve(None, newest=newest)
    assert lease_id == newest.id
    # The fallback lease does not cover August, so clipping is a no-op.
    assert (start, end) == (date(2026, 8, 1), date(2026, 8, 31))


@pytest.mark.asyncio
async def test_prefers_the_covering_lease_over_the_newest_one() -> None:
    """A payment under a parent lease must not adopt its successor's term."""
    parent = _lease(date(2026, 5, 3), date(2026, 8, 9))
    successor = _lease(date(2026, 8, 10), date(2027, 2, 9))
    lease_id, start, end = await _resolve(parent, newest=successor)
    assert lease_id == parent.id
    assert (start, end) == (date(2026, 8, 1), date(2026, 8, 9))


@pytest.mark.asyncio
async def test_no_lease_at_all_keeps_the_plain_calendar_month() -> None:
    lease_id, start, end = await _resolve(None)
    assert lease_id is None
    assert (start, end) == (date(2026, 8, 1), date(2026, 8, 31))


# ---------------------------------------------------------------------------
# Weekly / biweekly rent schedules
# ---------------------------------------------------------------------------

def _schedule(
    start_date: date, cadence: str = "weekly", end_date: date | None = None,
) -> SimpleNamespace:
    return SimpleNamespace(start_date=start_date, cadence=cadence, end_date=end_date)


# 2026-08-09 is a Sunday, so weeks run Sunday to Saturday.
_WEEKLY = _schedule(date(2026, 8, 9))


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("paid_on", "expected"),
    [
        (date(2026, 11, 29), (date(2026, 11, 29), date(2026, 12, 5))),
        (date(2026, 11, 30), (date(2026, 11, 29), date(2026, 12, 5))),
        (date(2026, 12, 4), (date(2026, 11, 29), date(2026, 12, 5))),
        # The eve of a week pays for the week ahead.
        (date(2026, 12, 5), (date(2026, 12, 6), date(2026, 12, 12))),
        (date(2026, 8, 8), (date(2026, 8, 9), date(2026, 8, 15))),
    ],
)
async def test_weekly_payer_gets_the_week_paid_for(
    paid_on: date, expected: tuple[date, date],
) -> None:
    _, start, end = await _resolve(None, schedules=[_WEEKLY], txn_date=paid_on)
    assert (start, end) == expected


@pytest.mark.asyncio
async def test_biweekly_payer_gets_two_weeks() -> None:
    schedule = _schedule(date(2026, 8, 9), "biweekly")
    _, start, end = await _resolve(None, schedules=[schedule], txn_date=date(2026, 8, 25))
    assert (start, end) == (date(2026, 8, 23), date(2026, 9, 5))


@pytest.mark.asyncio
async def test_weekly_period_is_clipped_to_the_lease_term() -> None:
    lease = _lease(date(2026, 5, 3), date(2027, 2, 6))
    schedule = _schedule(date(2026, 8, 9), end_date=date(2027, 2, 3))
    _, start, end = await _resolve(lease, schedules=[schedule], txn_date=date(2027, 2, 1))
    assert (start, end) == (date(2027, 1, 31), date(2027, 2, 3))


@pytest.mark.asyncio
async def test_payment_on_the_last_day_of_a_schedule_stays_in_it() -> None:
    schedule = _schedule(date(2026, 8, 9), end_date=date(2026, 8, 22))
    _, start, end = await _resolve(None, schedules=[schedule], txn_date=date(2026, 8, 22))
    assert (start, end) == (date(2026, 8, 16), date(2026, 8, 22))


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "schedule",
    [
        _schedule(date(2026, 5, 3), "monthly"),
        _schedule(date(2026, 8, 9)),
        _schedule(date(2026, 5, 3), end_date=date(2026, 7, 25)),
    ],
    ids=["monthly", "not-started", "ended"],
)
async def test_other_schedules_keep_the_calendar_month(schedule: SimpleNamespace) -> None:
    _, start, end = await _resolve(None, schedules=[schedule], txn_date=date(2026, 8, 1))
    assert (start, end) == (date(2026, 8, 1), date(2026, 8, 31))


@pytest.mark.parametrize(
    ("start", "end", "short", "long"),
    [
        (date(2026, 11, 1), date(2026, 11, 30), "Nov 2026", "November 1–30, 2026"),
        (date(2026, 11, 1), date(2026, 11, 7), "November 1–7, 2026", "November 1–7, 2026"),
        (
            date(2026, 11, 29), date(2026, 12, 5),
            "November 29, 2026 – December 5, 2026", "November 29, 2026 – December 5, 2026",
        ),
    ],
)
def test_email_period_text_matches_the_dates(
    start: date, end: date, short: str, long: str,
) -> None:
    assert format_period_short(start, end) == short
    assert format_period_long(start, end) == long


@pytest.mark.asyncio
async def test_payment_on_the_last_lease_day_stays_inside_the_lease() -> None:
    """An open-ended schedule must not push the receipt past the lease."""
    lease = _lease(date(2026, 5, 3), date(2026, 8, 22))
    _, start, end = await _resolve(
        lease, schedules=[_WEEKLY], tomorrow=None, txn_date=date(2026, 8, 22),
    )
    assert (start, end) == (date(2026, 8, 16), date(2026, 8, 22))


@pytest.mark.asyncio
async def test_payment_on_the_eve_of_a_successor_lease_goes_to_it() -> None:
    old = _lease(date(2026, 5, 3), date(2026, 8, 22))
    new = _lease(date(2026, 8, 23), date(2027, 2, 6))
    lease_id, start, end = await _resolve(
        old, schedules=[_WEEKLY], tomorrow=new, txn_date=date(2026, 8, 22),
    )
    assert lease_id == new.id
    assert (start, end) == (date(2026, 8, 23), date(2026, 8, 29))


@pytest.mark.asyncio
async def test_new_weekly_terms_win_on_the_eve_of_a_changeover() -> None:
    old = _schedule(date(2026, 8, 9), end_date=date(2026, 8, 22))
    new = _schedule(date(2026, 8, 23))
    _, start, end = await _resolve(None, schedules=[old, new], txn_date=date(2026, 8, 22))
    assert (start, end) == (date(2026, 8, 23), date(2026, 8, 29))


@pytest.mark.asyncio
async def test_last_weekly_payment_before_monthly_terms_keeps_its_week() -> None:
    old = _schedule(date(2026, 8, 9), end_date=date(2026, 8, 31))
    new = _schedule(date(2026, 9, 1), "monthly")
    _, start, end = await _resolve(None, schedules=[old, new], txn_date=date(2026, 8, 31))
    assert (start, end) == (date(2026, 8, 30), date(2026, 8, 31))


def test_period_across_a_year_end_names_both_years() -> None:
    assert format_period_long(date(2026, 12, 27), date(2027, 1, 2)) == (
        "December 27, 2026 – January 2, 2027"
    )


@pytest.mark.asyncio
async def test_an_open_ended_successor_lease_takes_the_eve_payment() -> None:
    """A successor with no ``ends_on`` still holds the day after the old lease ends."""
    old = _lease(date(2026, 5, 3), date(2026, 8, 22))
    new = _lease(date(2026, 8, 23), None)
    lease_id, start, end = await _resolve(
        old, schedules=[_WEEKLY], tomorrow=new, txn_date=date(2026, 8, 22),
    )
    assert lease_id == new.id
    assert (start, end) == (date(2026, 8, 23), date(2026, 8, 29))
