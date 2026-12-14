"""``/people``, and how people follow their company and application."""
from __future__ import annotations

import uuid
from collections.abc import Callable
from typing import Any

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.company.company import Company
from app.models.people.person import Person

_PROFILE = "https://www.linkedin.com/in/ada-lovelace/"


async def _company(db: AsyncSession, user_id: str, name: str) -> str:
    company = Company(user_id=uuid.UUID(user_id), name=name)
    db.add(company)
    await db.commit()
    return str(company.id)


async def _application(authed: AsyncClient, company_id: str) -> str:
    resp = await authed.post("/applications", json={"company_id": company_id, "role_title": "Engineer"})
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


async def _add(authed: AsyncClient, company_id: str, **fields: Any) -> dict:
    resp = await authed.post("/people", json={"company_id": company_id, **fields})
    assert resp.status_code == 201, resp.text
    return resp.json()


@pytest_asyncio.fixture
async def session(
    db: AsyncSession, user_factory: Callable[..., Any], as_user: Callable[..., Any],
):
    """A signed-in client, its user id and one of its companies."""
    user = await user_factory()
    company_id = await _company(db, user["id"], "Acme")
    async with await as_user(user) as authed:
        yield authed, user["id"], company_id


class TestAdd:
    async def test_without_an_application(self, session) -> None:
        authed, user_id, company_id = session
        person = await _add(
            authed, company_id, name="Ada", title="Staff Engineer", role="alumni",
            notes="Same school", linkedin_url="linkedin.com/in/Ada-Lovelace?utm=x",
        )
        assert person["user_id"] == user_id
        assert person["company_id"] == company_id
        assert person["application_id"] is None
        assert person["title"] == "Staff Engineer"
        assert person["role"] == "alumni"
        assert person["linkedin_url"] == _PROFILE

    @pytest.mark.parametrize("role", ["engineer", "peer"])
    async def test_new_relationships(self, session, role: str) -> None:
        authed, _, company_id = session
        assert (await _add(authed, company_id, name="Ada", role=role))["role"] == role

    async def test_a_link_alone_is_enough_and_blanks_are_dropped(self, session) -> None:
        authed, _, company_id = session
        person = await _add(authed, company_id, name="  ", email="", linkedin_url=_PROFILE)
        assert person["name"] is None
        assert person["email"] is None

    @pytest.mark.parametrize(
        "fields",
        [
            {},
            {"title": "Engineer", "notes": "x"},
            {"name": "Ada", "linkedin_url": "https://example.com/in/ada"},
            {"name": "Ada", "role": "boss"},
            {"name": "Ada", "user_id": str(uuid.uuid4())},
        ],
    )
    async def test_refused_bodies(self, session, fields: dict) -> None:
        authed, _, company_id = session
        resp = await authed.post("/people", json={"company_id": company_id, **fields})
        assert resp.status_code == 422, resp.text

    async def test_company_is_required(self, session) -> None:
        authed, _, _ = session
        assert (await authed.post("/people", json={"name": "Ada"})).status_code == 422

    async def test_application_must_be_at_the_company(self, session, db: AsyncSession) -> None:
        authed, user_id, company_id = session
        other = await _company(db, user_id, "Globex")
        application_id = await _application(authed, other)
        resp = await authed.post(
            "/people", json={"company_id": company_id, "application_id": application_id, "name": "Ada"},
        )
        assert resp.status_code == 422, resp.text
        assert resp.json()["detail"][0]["loc"] == ["body", "application_id"]

    async def test_same_profile_twice_is_a_409_naming_the_first(self, session, db: AsyncSession) -> None:
        authed, user_id, company_id = session
        first = await _add(authed, company_id, linkedin_url=_PROFILE)
        other = await _company(db, user_id, "Globex")
        resp = await authed.post(
            "/people", json={"company_id": other, "name": "Ada", "linkedin_url": "linkedin.com/in/ADA-lovelace"},
        )
        assert resp.status_code == 409, resp.text
        assert resp.json()["detail"]["existing_id"] == first["id"]

    async def test_losing_a_race_for_the_profile_is_also_a_409(self, session, monkeypatch) -> None:
        from app.repositories.people import person_repository

        authed, _, company_id = session
        first = await _add(authed, company_id, linkedin_url=_PROFILE)
        real = person_repository.get_by_linkedin_slug
        calls = 0

        async def _missed_once(*args: Any) -> Person | None:
            nonlocal calls
            calls += 1
            return None if calls == 1 else await real(*args)

        monkeypatch.setattr(person_repository, "get_by_linkedin_slug", _missed_once)
        resp = await authed.post("/people", json={"company_id": company_id, "linkedin_url": _PROFILE})
        assert resp.status_code == 409, resp.text
        assert resp.json()["detail"]["existing_id"] == first["id"]


class TestList:
    async def test_filters(self, session, db: AsyncSession) -> None:
        authed, user_id, company_id = session
        application_id = await _application(authed, company_id)
        other = await _company(db, user_id, "Globex")
        for_app = await _add(authed, company_id, application_id=application_id, name="For app")
        at_company = await _add(authed, company_id, name="At company")
        elsewhere = await _add(authed, other, name="Elsewhere")

        async def ids(query: str) -> list[str]:
            resp = await authed.get(f"/people{query}")
            assert resp.status_code == 200, resp.text
            return [p["id"] for p in resp.json()["items"]]

        assert await ids("") == [for_app["id"], at_company["id"], elsewhere["id"]]
        assert await ids(f"?company_id={company_id}") == [for_app["id"], at_company["id"]]
        assert await ids(f"?application_id={application_id}") == [for_app["id"]]
        assert await ids(f"?company_id={other}&application_id={application_id}") == []


class TestEdit:
    async def test_changes_only_what_is_sent(self, session) -> None:
        authed, _, company_id = session
        person = await _add(authed, company_id, name="Ada", title="Engineer", linkedin_url=_PROFILE)
        resp = await authed.patch(f"/people/{person['id']}", json={"title": "Director", "name": None, "email": "a@example.com"})
        assert resp.status_code == 200, resp.text
        assert resp.json()["title"] == "Director"
        assert resp.json()["name"] is None
        assert resp.json()["linkedin_url"] == _PROFILE
        assert (await authed.get(f"/people/{person['id']}")).json()["title"] == "Director"

    async def test_must_stay_identifiable(self, session) -> None:
        authed, _, company_id = session
        person = await _add(authed, company_id, name="Ada")
        resp = await authed.patch(f"/people/{person['id']}", json={"name": None})
        assert resp.status_code == 422, resp.text

    async def test_attach_and_detach_an_application(self, session, db: AsyncSession) -> None:
        authed, user_id, company_id = session
        application_id = await _application(authed, company_id)
        elsewhere = await _application(authed, await _company(db, user_id, "Globex"))
        person = await _add(authed, company_id, name="Ada")

        url = f"/people/{person['id']}"
        assert (await authed.patch(url, json={"application_id": elsewhere})).status_code == 422
        attached = await authed.patch(url, json={"application_id": application_id})
        assert attached.json()["application_id"] == application_id
        assert (await authed.patch(url, json={"application_id": None})).json()["application_id"] is None

    async def test_another_users_application_is_refused(
        self,
        session,
        db: AsyncSession,
        user_factory: Callable[..., Any],
        as_user: Callable[..., Any],
    ) -> None:
        authed, _, company_id = session
        person = await _add(authed, company_id, name="Ada")
        other_user = await user_factory()
        their_company = await _company(db, other_user["id"], "Acme")
        async with await as_user(other_user) as other:
            theirs = await _application(other, their_company)

        url = f"/people/{person['id']}"
        resp = await authed.patch(url, json={"application_id": theirs})
        assert resp.status_code == 422, resp.text
        assert resp.json()["detail"][0]["loc"] == ["body", "application_id"]
        assert (await authed.get(url)).json()["application_id"] is None

    async def test_an_older_link_survives_being_sent_back(self, session, db: AsyncSession) -> None:
        authed, user_id, company_id = session
        person = Person(
            user_id=uuid.UUID(user_id), company_id=uuid.UUID(company_id), name="Ada",
            linkedin_url="https://example.com/ada ",
        )
        db.add(person)
        await db.commit()
        url = f"/people/{person.id}"

        kept = await authed.patch(url, json={"title": "Engineer", "linkedin_url": "https://example.com/ada"})
        assert kept.status_code == 200, kept.text
        assert kept.json()["linkedin_url"] == "https://example.com/ada "
        refused = await authed.patch(url, json={"linkedin_url": "https://example.com/other"})
        assert refused.status_code == 422, refused.text
        assert refused.json()["detail"][0]["loc"] == ["body", "linkedin_url"]

    async def test_changing_to_a_saved_profile_is_a_409(self, session) -> None:
        authed, _, company_id = session
        first = await _add(authed, company_id, linkedin_url=_PROFILE)
        second = await _add(authed, company_id, name="Grace")
        resp = await authed.patch(f"/people/{second['id']}", json={"linkedin_url": _PROFILE})
        assert resp.status_code == 409, resp.text
        assert resp.json()["detail"]["existing_id"] == first["id"]

    async def test_clearing_the_link_frees_the_profile(self, session) -> None:
        authed, _, company_id = session
        first = await _add(authed, company_id, name="Ada", linkedin_url=_PROFILE)
        await authed.patch(f"/people/{first['id']}", json={"linkedin_url": None})
        await _add(authed, company_id, linkedin_url=_PROFILE)

    async def test_company_cannot_be_edited(self, session) -> None:
        authed, _, company_id = session
        person = await _add(authed, company_id, name="Ada")
        resp = await authed.patch(f"/people/{person['id']}", json={"company_id": str(uuid.uuid4())})
        assert resp.status_code == 422, resp.text


class TestFollowsCompanyAndApplication:
    async def test_delete(self, session) -> None:
        authed, _, company_id = session
        person = await _add(authed, company_id, name="Ada")
        assert (await authed.delete(f"/people/{person['id']}")).status_code == 204
        assert (await authed.get(f"/people/{person['id']}")).status_code == 404

    async def test_deleting_the_application_keeps_the_person(self, session) -> None:
        authed, _, company_id = session
        application_id = await _application(authed, company_id)
        person = await _add(authed, company_id, application_id=application_id, name="Ada")
        assert (await authed.delete(f"/applications/{application_id}")).status_code == 204
        resp = await authed.get(f"/people/{person['id']}")
        assert resp.status_code == 200, resp.text
        # The delete is soft: the row stays, so the link to it does too.
        assert resp.json()["application_id"] == application_id

    async def test_deleting_the_company_deletes_its_people(self, session) -> None:
        authed, _, company_id = session
        application_id = await _application(authed, company_id)
        linked = await _add(authed, company_id, application_id=application_id, name="Ada")
        loose = await _add(authed, company_id, name="Grace")
        assert (await authed.delete(f"/applications/{application_id}")).status_code == 204
        assert (await authed.delete(f"/companies/{company_id}")).status_code == 204
        for person in (linked, loose):
            assert (await authed.get(f"/people/{person['id']}")).status_code == 404

    async def test_moving_the_application_moves_its_people(self, session, db: AsyncSession) -> None:
        authed, user_id, company_id = session
        other = await _company(db, user_id, "Globex")
        application_id = await _application(authed, company_id)
        linked = await _add(authed, company_id, application_id=application_id, name="Ada")
        loose = await _add(authed, company_id, name="Grace")
        resp = await authed.patch(f"/applications/{application_id}", json={"company_id": other})
        assert resp.status_code == 200, resp.text
        assert (await authed.get(f"/people/{linked['id']}")).json()["company_id"] == other
        assert (await authed.get(f"/people/{loose['id']}")).json()["company_id"] == company_id


class TestOlderContactRoutes:
    async def test_add_lands_on_the_company_with_a_normalised_link(self, session) -> None:
        authed, _, company_id = session
        application_id = await _application(authed, company_id)
        resp = await authed.post(
            f"/applications/{application_id}/contacts",
            json={"name": "Ada", "linkedin_url": "linkedin.com/in/ada-lovelace"},
        )
        assert resp.status_code == 201, resp.text
        assert resp.json()["linkedin_url"] == _PROFILE
        person = (await authed.get(f"/people/{resp.json()['id']}")).json()
        assert person["company_id"] == company_id

    async def test_the_same_person_on_a_second_application_is_still_added(self, session) -> None:
        authed, _, company_id = session
        first = await _add(authed, company_id, linkedin_url=_PROFILE)
        application_id = await _application(authed, company_id)
        resp = await authed.post(
            f"/applications/{application_id}/contacts", json={"name": "Ada", "linkedin_url": _PROFILE},
        )
        assert resp.status_code == 201, resp.text
        assert resp.json()["id"] != first["id"]

    async def test_losing_a_race_for_the_profile_still_saves_the_person(
        self, session, monkeypatch,
    ) -> None:
        from app.repositories.people import person_repository

        authed, _, company_id = session
        first = await _add(authed, company_id, linkedin_url=_PROFILE)
        application_id = await _application(authed, company_id)

        async def _not_saved_yet(*args: Any) -> None:
            return None

        monkeypatch.setattr(person_repository, "get_by_linkedin_slug", _not_saved_yet)
        resp = await authed.post(
            f"/applications/{application_id}/contacts", json={"name": "Ada", "linkedin_url": _PROFILE},
        )
        assert resp.status_code == 201, resp.text
        assert resp.json()["id"] != first["id"]
        assert resp.json()["linkedin_url"] == _PROFILE
        saved = await authed.get(f"/people?application_id={application_id}")
        assert [p["id"] for p in saved.json()["items"]] == [resp.json()["id"]]

    async def test_a_link_that_is_not_a_profile_is_refused(self, session) -> None:
        authed, _, company_id = session
        application_id = await _application(authed, company_id)
        resp = await authed.post(
            f"/applications/{application_id}/contacts",
            json={"name": "Ada", "linkedin_url": "https://example.com/ada"},
        )
        assert resp.status_code == 422, resp.text
