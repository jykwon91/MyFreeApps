"""PATCH /people/{id} with ``expected_updated_at``: an update is refused when the
person changed since the caller read them.

The version is the row's ``updated_at``, sent back exactly as the API returned it.
"""
from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from typing import Any

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.api import people as people_api
from app.models.company.company import Company
from app.models.people.person import Person
from app.repositories.people import person_repository
from app.schemas.people.person_update_request import PersonUpdateRequest
from app.services.people import person_service
from app.services.people.person_changed_error import PersonChangedError

# How long the concurrency test waits for both writers to queue on the row lock.
_QUEUE_DEADLINE_SECONDS = 10


@pytest_asyncio.fixture
async def session(
    db: AsyncSession, user_factory: Callable[..., Any], as_user: Callable[..., Any],
):
    """A signed-in client, the user's id, and a saved person to change."""
    user = await user_factory()
    company = Company(user_id=uuid.UUID(user["id"]), name="Acme")
    db.add(company)
    await db.commit()
    async with await as_user(user) as authed:
        resp = await authed.post("/people", json={"company_id": str(company.id), "name": "Ada"})
        assert resp.status_code == 201, resp.text
        yield authed, uuid.UUID(user["id"]), resp.json()


async def _patch(authed: AsyncClient, person_id: str, **fields: Any):
    return await authed.patch(f"/people/{person_id}", json=fields)


async def _stored(db: AsyncSession, person_id: str) -> Person:
    result = await db.execute(
        select(Person).where(Person.id == uuid.UUID(person_id)).execution_options(populate_existing=True),
    )
    return result.scalar_one()


class TestStaleVersion:
    async def test_is_refused_with_the_current_person(self, session, db: AsyncSession) -> None:
        authed, _, person = session
        elsewhere = await _patch(authed, person["id"], status="requested", expected_updated_at=person["updated_at"])
        assert elsewhere.status_code == 200, elsewhere.text

        resp = await _patch(authed, person["id"], status="messaged", expected_updated_at=person["updated_at"])

        assert resp.status_code == 409, resp.text
        detail = resp.json()["detail"]
        assert detail["code"] == "PERSON_CHANGED"
        assert detail["message"] == "This person was changed since you opened it. Review them and try again."
        assert detail["current"] == elsewhere.json()
        assert (await _stored(db, person["id"])).status == "requested"

    async def test_an_undo_does_not_put_back_over_a_later_change(self, session, db: AsyncSession) -> None:
        """The phone's Undo sends the version its change returned; a change made since wins."""
        authed, _, person = session
        changed = (await _patch(authed, person["id"], status="requested", expected_updated_at=person["updated_at"])).json()
        later = await _patch(authed, person["id"], next_follow_up_on="2030-01-02", expected_updated_at=changed["updated_at"])
        assert later.status_code == 200, later.text

        undo = await _patch(
            authed, person["id"],
            status="to_contact", next_follow_up_on=person["next_follow_up_on"], expected_updated_at=changed["updated_at"],
        )

        assert undo.status_code == 409, undo.text
        stored = await _stored(db, person["id"])
        assert (stored.status, stored.next_follow_up_on.isoformat()) == ("requested", "2030-01-02")

    async def test_a_change_to_another_field_counts(self, session) -> None:
        authed, _, person = session
        drafted = await _patch(authed, person["id"], connection_note="Hi Ada", expected_updated_at=person["updated_at"])
        assert drafted.status_code == 200, drafted.text

        resp = await _patch(authed, person["id"], notes="Met at a meetup", expected_updated_at=person["updated_at"])

        assert resp.status_code == 409, resp.text


class TestMatchingVersion:
    async def test_is_applied_and_moves_the_version(self, session, db: AsyncSession) -> None:
        authed, _, person = session

        resp = await _patch(authed, person["id"], status="requested", expected_updated_at=person["updated_at"])

        assert resp.status_code == 200, resp.text
        saved = resp.json()
        assert saved["status"] == "requested"
        assert saved["next_follow_up_on"] is not None
        assert saved["updated_at"] != person["updated_at"]
        assert (await _stored(db, person["id"])).status == "requested"

    async def test_the_returned_version_is_good_for_the_next_change(self, session) -> None:
        authed, _, person = session
        first = (await _patch(authed, person["id"], title="Engineer", expected_updated_at=person["updated_at"])).json()

        second = await _patch(authed, person["id"], title="Manager", expected_updated_at=first["updated_at"])

        assert second.status_code == 200, second.text
        assert second.json()["title"] == "Manager"


class TestNoVersion:
    async def test_applies_as_before_whatever_changed(self, session, db: AsyncSession) -> None:
        authed, _, person = session
        assert (await _patch(authed, person["id"], status="requested")).status_code == 200

        resp = await _patch(authed, person["id"], status="messaged")

        assert resp.status_code == 200, resp.text
        assert (await _stored(db, person["id"])).status == "messaged"

    async def test_is_logged_once(
        self, session, caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        authed, _, person = session
        monkeypatch.setattr(people_api, "_unversioned_update_logged", False)
        caplog.set_level(logging.INFO, logger=people_api.__name__)

        await _patch(authed, person["id"], title="Engineer")
        await _patch(authed, person["id"], title="Manager")
        versioned = (await authed.get(f"/people/{person['id']}")).json()
        await _patch(authed, person["id"], title="Director", expected_updated_at=versioned["updated_at"])

        logged = [record for record in caplog.records if record.name == people_api.__name__]
        assert [record.levelno for record in logged] == [logging.INFO]
        assert "expected_updated_at" in logged[0].getMessage()


class TestStaleVersionWithValuesAlreadyHeld:
    """A stale version is refused even when the person already holds what the update sends:
    answering 200 would hand the caller the current version, and an Undo sent on it would
    write the caller's old values over another device's change."""

    async def test_the_same_change_sent_again_is_refused_with_the_current_person(self, session, db: AsyncSession) -> None:
        authed, _, person = session
        first = (await _patch(authed, person["id"], status="requested", expected_updated_at=person["updated_at"])).json()

        again = await _patch(authed, person["id"], status="requested", expected_updated_at=person["updated_at"])

        assert again.status_code == 409, again.text
        assert again.json()["detail"]["current"] == first
        assert (await _stored(db, person["id"])).updated_at.isoformat() == first["updated_at"].replace("Z", "+00:00")

    async def test_a_change_made_elsewhere_then_undone_here_keeps_the_other_devices_change(self, session, db: AsyncSession) -> None:
        """The phone holds the person at V1 (to_contact, no follow-up). The website moves them
        to requested and sets a follow-up day. The phone then taps requested on V1."""
        authed, _, phone_card = session
        person_id = phone_card["id"]
        web = (await _patch(authed, person_id, status="requested", expected_updated_at=phone_card["updated_at"])).json()
        web = (await _patch(authed, person_id, next_follow_up_on="2031-05-05", expected_updated_at=web["updated_at"])).json()

        tapped = await _patch(authed, person_id, status="requested", expected_updated_at=phone_card["updated_at"])

        assert tapped.status_code == 409, tapped.text
        assert tapped.json()["detail"]["current"] == web
        # Nothing was written, so the phone has no change to undo. Were it offered one on the
        # version it was handed, the Undo would carry the phone's old values:
        undo = await _patch(
            authed, person_id, status=phone_card["status"], next_follow_up_on=phone_card["next_follow_up_on"],
            expected_updated_at=phone_card["updated_at"],
        )
        assert undo.status_code == 409, undo.text
        stored = await _stored(db, person_id)
        assert (stored.status, stored.next_follow_up_on.isoformat()) == ("requested", "2031-05-05")


async def test_of_two_concurrent_writers_on_one_version_one_wins_and_one_is_refused(
    session, db: AsyncSession, db_engine: AsyncEngine, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Both writers read the same version. A third session holds the row until both
    are queued on it, so they really overlap; the row lock makes the second one see
    the first one's write and refuse."""
    _, user_id, person = session
    person_id = uuid.UUID(person["id"])
    sessions = async_sessionmaker(db_engine, expire_on_commit=False)

    @asynccontextmanager
    async def _own_transaction() -> AsyncIterator[AsyncSession]:
        async with sessions() as own, own.begin():
            yield own

    # Each writer in its own transaction on its own connection, as two requests are.
    monkeypatch.setattr(person_service, "unit_of_work", _own_transaction)

    async with sessions() as holder:
        assert await person_repository.get_by_id(holder, person_id, user_id, for_update=True) is not None

        async def write(status: str) -> str:
            request = PersonUpdateRequest(status=status, expected_updated_at=person["updated_at"])
            try:
                await person_service.update_person(user_id, person_id, request)
            except PersonChangedError:
                return "refused"
            return "saved"

        writers = [asyncio.create_task(write("requested")), asyncio.create_task(write("messaged"))]
        await _until_waiting_on_locks(db_engine, writers, count=2)
        await holder.rollback()
        outcomes = await asyncio.gather(*writers)

    assert sorted(outcomes) == ["refused", "saved"]
    stored = await _stored(db, person["id"])
    assert stored.status in {"requested", "messaged"}


async def _until_waiting_on_locks(engine: AsyncEngine, writers: list[asyncio.Task[str]], *, count: int) -> None:
    """Wait (up to a deadline) until ``count`` sessions are blocked on a lock.

    Each check is its own transaction: pg_stat_activity is a snapshot taken once per transaction.
    """
    query = text(
        "SELECT count(*) FROM pg_stat_activity "
        "WHERE wait_event_type = 'Lock' AND datname = current_database()",
    )

    async def waiting() -> int:
        async with engine.connect() as connection:
            return (await connection.execute(query)).scalar_one()

    async with asyncio.timeout(_QUEUE_DEADLINE_SECONDS):
        while await waiting() < count:
            done = [task for task in writers if task.done()]
            if done:
                raise AssertionError(f"a writer finished before the row was released: {done[0].result()}")
            await asyncio.sleep(0.01)
