"""Outreach status and follow-up days on ``/people``."""
from __future__ import annotations

import datetime as dt
import logging
import uuid
from collections.abc import Callable
from typing import Any
from zoneinfo import ZoneInfo

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.follow_up_rules import is_follow_up_due
from app.core.local_date import date_in_zone
from app.models.company.company import Company

_NOON = dt.datetime(2026, 12, 14, 12, 0, tzinfo=dt.timezone.utc)


def _utc_today() -> dt.date:
    return dt.datetime.now(dt.timezone.utc).date()


def _in(days: int) -> str:
    return (_utc_today() + dt.timedelta(days=days)).isoformat()


@pytest_asyncio.fixture
async def session(
    db: AsyncSession, user_factory: Callable[..., Any], as_user: Callable[..., Any],
):
    """A signed-in client and one of its companies, on a profile with no timezone."""
    user = await user_factory()
    company = Company(user_id=uuid.UUID(user["id"]), name="Acme")
    db.add(company)
    await db.commit()
    async with await as_user(user) as authed:
        yield authed, str(company.id)


async def _add(authed: AsyncClient, company_id: str, name: str = "Ada") -> dict:
    resp = await authed.post("/people", json={"company_id": company_id, "name": name})
    assert resp.status_code == 201, resp.text
    return resp.json()


async def _patch(authed: AsyncClient, person: dict, **fields: Any) -> dict:
    resp = await authed.patch(f"/people/{person['id']}", json=fields)
    assert resp.status_code == 200, resp.text
    return resp.json()


class TestNewPerson:
    async def test_starts_as_to_contact_with_nothing_scheduled(self, session) -> None:
        authed, company_id = session
        person = await _add(authed, company_id)
        assert person["status"] == "to_contact"
        assert person["status_changed_at"] is None
        assert person["next_follow_up_on"] is None
        assert person["follow_up_due"] is False
        assert person["company_name"] == "Acme"


class TestStatusChange:
    @pytest.mark.parametrize(("status", "days"), [("requested", 7), ("messaged", 5)])
    async def test_schedules_the_follow_up(self, session, status: str, days: int) -> None:
        authed, company_id = session
        person = await _patch(authed, await _add(authed, company_id), status=status)
        assert person["status"] == status
        assert person["next_follow_up_on"] == _in(days)
        assert person["status_changed_at"] is not None
        assert person["company_name"] == "Acme"

    async def test_a_sent_day_wins_over_the_default(self, session) -> None:
        authed, company_id = session
        person = await _patch(
            authed, await _add(authed, company_id), status="requested", next_follow_up_on=_in(2),
        )
        assert person["next_follow_up_on"] == _in(2)

    async def test_a_sent_null_leaves_nothing_scheduled(self, session) -> None:
        authed, company_id = session
        person = await _patch(
            authed, await _add(authed, company_id), status="messaged", next_follow_up_on=None,
        )
        assert person["next_follow_up_on"] is None

    async def test_closed_clears_the_day(self, session) -> None:
        authed, company_id = session
        person = await _patch(authed, await _add(authed, company_id), status="requested")
        closed = await _patch(authed, person, status="closed")
        assert closed["next_follow_up_on"] is None
        assert closed["follow_up_due"] is False

    @pytest.mark.parametrize("status", ["to_contact", "connected", "replied"])
    async def test_other_statuses_keep_the_day(self, session, status: str) -> None:
        authed, company_id = session
        person = await _patch(authed, await _add(authed, company_id), status="messaged")
        assert (await _patch(authed, person, status=status))["next_follow_up_on"] == _in(5)

    async def test_the_same_status_again_changes_nothing(self, session) -> None:
        authed, company_id = session
        person = await _patch(
            authed, await _add(authed, company_id), status="requested", next_follow_up_on=_in(1),
        )
        again = await _patch(authed, person, status="requested")
        assert again["status_changed_at"] == person["status_changed_at"]
        assert again["next_follow_up_on"] == _in(1)

    async def test_editing_something_else_is_not_a_change(self, session) -> None:
        authed, company_id = session
        person = await _patch(authed, await _add(authed, company_id), title="Engineer")
        assert person["status_changed_at"] is None

    async def test_the_day_can_be_set_and_cleared_on_its_own(self, session) -> None:
        authed, company_id = session
        person = await _patch(authed, await _add(authed, company_id), next_follow_up_on=_in(0))
        assert (person["status"], person["follow_up_due"]) == ("to_contact", True)
        cleared = await _patch(authed, person, next_follow_up_on="")
        assert cleared["next_follow_up_on"] is None

    @pytest.mark.parametrize(
        "fields", [{"status": "ghosted"}, {"status": None}, {"next_follow_up_on": "soon"}],
    )
    async def test_refused(self, session, fields: dict) -> None:
        authed, company_id = session
        person = await _add(authed, company_id)
        resp = await authed.patch(f"/people/{person['id']}", json=fields)
        assert resp.status_code == 422, resp.text

    async def test_status_is_not_set_on_create(self, session) -> None:
        authed, company_id = session
        resp = await authed.post(
            "/people", json={"company_id": company_id, "name": "Ada", "status": "requested"},
        )
        assert resp.status_code == 422, resp.text


class TestListFilters:
    async def test_due_is_today_or_earlier_and_not_closed(self, session) -> None:
        authed, company_id = session
        for name, days in (("Today", 0), ("Older", -3), ("Tomorrow", 1)):
            await _patch(authed, await _add(authed, company_id, name), next_follow_up_on=_in(days))
        await _add(authed, company_id, "Unscheduled")
        closed = await _add(authed, company_id, "Closed")
        await _patch(authed, closed, status="closed", next_follow_up_on=_in(-1))

        body = (await authed.get("/people?due=true")).json()

        assert [p["name"] for p in body["items"]] == ["Older", "Today"]
        assert body["total"] == 2
        assert all(p["follow_up_due"] and p["company_name"] == "Acme" for p in body["items"])
        assert (await authed.get("/people?due=1")).json()["total"] == 2

    async def test_by_status(self, session) -> None:
        authed, company_id = session
        await _add(authed, company_id, "Waiting")
        await _patch(authed, await _add(authed, company_id, "Asked"), status="requested")

        body = (await authed.get("/people?status=requested")).json()

        assert [p["name"] for p in body["items"]] == ["Asked"]

    async def test_unknown_status(self, session) -> None:
        authed, _ = session
        assert (await authed.get("/people?status=ghosted")).status_code == 422


class TestTheUsersOwnDay:
    async def test_the_profile_timezone_decides_what_is_due(self, session) -> None:
        authed, company_id = session
        # Fourteen hours ahead of UTC, then twelve behind: never both on the same day.
        ahead, behind = "Pacific/Kiritimati", "Etc/GMT+12"
        ahead_today = dt.datetime.now(ZoneInfo(ahead)).date()
        person = await _patch(
            authed, await _add(authed, company_id), next_follow_up_on=ahead_today.isoformat(),
        )
        for zone, expected in ((ahead, 1), (behind, 0)):
            assert (await authed.patch("/profile", json={"timezone": zone})).status_code == 200
            assert (await authed.get("/people?due=true")).json()["total"] == expected
            assert (await authed.get(f"/people/{person['id']}")).json()["follow_up_due"] is bool(expected)

    async def test_the_default_day_counts_from_that_timezone(self, session) -> None:
        authed, company_id = session
        zone = "Pacific/Kiritimati"
        assert (await authed.patch("/profile", json={"timezone": zone})).status_code == 200
        person = await _patch(authed, await _add(authed, company_id), status="messaged")
        expected = dt.datetime.now(ZoneInfo(zone)).date() + dt.timedelta(days=5)
        assert person["next_follow_up_on"] == expected.isoformat()

    @pytest.mark.parametrize(
        ("zone", "day"),
        [
            (None, 14), ("", 14), ("Mars/Olympus", 14), ("../etc", 14),
            ("Pacific/Kiritimati", 15), ("Etc/GMT+12", 14),
        ],
    )
    def test_date_in_zone(self, zone: str | None, day: int) -> None:
        assert date_in_zone(_NOON, zone) == dt.date(2026, 12, day)

    def test_unknown_zone_name_is_not_logged(self, caplog: pytest.LogCaptureFixture) -> None:
        with caplog.at_level(logging.WARNING, logger="app.core.local_date"):
            date_in_zone(_NOON, "Mars/Olympus")
        assert "Unknown profile timezone" in caplog.text
        assert "Mars" not in caplog.text


def test_nothing_is_due_without_a_day() -> None:
    assert is_follow_up_due("requested", None, _utc_today()) is False
