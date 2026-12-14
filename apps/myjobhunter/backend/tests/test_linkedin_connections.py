"""Importing LinkedIn connections and seeing who the user knows. All names are made up."""
from __future__ import annotations

import io
import uuid
import zipfile
from collections.abc import Callable
from typing import Any

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.linkedin_connection_limits import CONNECTIONS_UPLOAD_MAX_BYTES
from app.models.company.company import Company
from app.models.discovery.discovered_job import DiscoveredJob
from app.models.people.linkedin_connection import LinkedInConnection

_IMPORT = "/linkedin-connections/import"
_HEADER = "First Name,Last Name,URL,Email Address,Company,Position,Connected On\n"


def _line(first: str, company: str, *, slug: str | None = None, position: str = "Engineer") -> str:
    url = f"https://www.linkedin.com/in/{slug}" if slug else ""
    return f"{first},Example,{url},{first.lower()}@example.com,{company},{position},05 Jan 2024\n"


def _csv(*lines: str) -> dict:
    return {"file": ("Connections.csv", (_HEADER + "".join(lines)).encode(), "text/csv")}


_THREE = (
    _line("Ada", '"Acme, Inc."', slug="ada"),
    _line("Grace", "The Acme Co"),
    _line("Alan", "Globex", slug="alan"),
)


async def _company(db: AsyncSession, user_id: str, name: str) -> str:
    company = Company(user_id=uuid.UUID(user_id), name=name)
    db.add(company)
    await db.commit()
    return str(company.id)


@pytest_asyncio.fixture
async def session(
    db: AsyncSession, user_factory: Callable[..., Any], as_user: Callable[..., Any],
):
    """A signed-in client, its user id and one of its companies."""
    user = await user_factory()
    company_id = await _company(db, user["id"], "Acme")
    async with await as_user(user) as authed:
        yield authed, user["id"], company_id


async def _import(authed: AsyncClient, *lines: str) -> dict:
    resp = await authed.post(_IMPORT, files=_csv(*lines))
    assert resp.status_code == 200, resp.text
    return resp.json()


async def _known(authed: AsyncClient, company_id: str) -> dict[str, dict]:
    resp = await authed.get(f"/companies/{company_id}/connections")
    assert resp.status_code == 200, resp.text
    return {item["first_name"]: item for item in resp.json()["items"]}


async def _track(authed: AsyncClient, connection_id: str, company_id: str, **extra: str):
    return await authed.post(
        f"/linkedin-connections/{connection_id}/track", json={"company_id": company_id, **extra},
    )


class TestImport:
    async def test_import_summary_and_delete(self, session) -> None:
        authed, _, _ = session
        empty = {"count": 0, "imported_at": None}
        assert (await authed.get("/linkedin-connections/summary")).json() == empty

        assert await _import(authed, *_THREE, "broken,row\n") == {"imported": 3, "skipped": 1}
        summary = (await authed.get("/linkedin-connections/summary")).json()
        assert summary["count"] == 3
        assert summary["imported_at"]

        assert (await authed.delete("/linkedin-connections")).status_code == 204
        assert (await authed.get("/linkedin-connections/summary")).json() == empty

    async def test_the_export_zip(self, session) -> None:
        authed, _, _ = session
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:
            archive.writestr("Connections.csv", _HEADER + _THREE[0])
        files = {"file": ("export.zip", buffer.getvalue(), "application/zip")}
        resp = await authed.post(_IMPORT, files=files)
        assert resp.json() == {"imported": 1, "skipped": 0}

    async def test_a_new_file_replaces_the_old(self, session) -> None:
        authed, _, company_id = session
        await _import(authed, *_THREE)
        await _import(authed, _line("Edsger", "Acme"))
        assert list(await _known(authed, company_id)) == ["Edsger"]
        assert (await authed.get("/linkedin-connections/summary")).json()["count"] == 1

    async def test_more_rows_than_one_batch(self, session) -> None:
        authed, _, _ = session
        lines = [_line(f"P{n}", "Acme") for n in range(2500)]
        assert (await _import(authed, *lines))["imported"] == 2500

    @pytest.mark.parametrize(
        ("name", "content", "status"),
        [
            ("contacts.xlsx", b"x", 415),
            ("Connections.csv", b"name\nAda\n", 422),
            ("Connections.csv", _HEADER.encode(), 422),
            ("Connections.csv", b"x" * (CONNECTIONS_UPLOAD_MAX_BYTES + 1), 413),
        ],
        ids=["type", "header", "no rows", "too large"],
    )
    async def test_a_refused_file_keeps_what_was_there(
        self, session, name: str, content: bytes, status: int,
    ) -> None:
        authed, _, _ = session
        await _import(authed, *_THREE)
        resp = await authed.post(_IMPORT, files={"file": (name, content, "text/csv")})
        assert resp.status_code == status, resp.text
        assert isinstance(resp.json()["detail"], str)
        assert (await authed.get("/linkedin-connections/summary")).json()["count"] == 3

    async def test_emails_are_not_stored(self, session, db: AsyncSession) -> None:
        authed, user_id, _ = session
        await _import(authed, *_THREE)
        rows = await db.execute(
            select(LinkedInConnection).where(LinkedInConnection.user_id == uuid.UUID(user_id)),
        )
        stored = [
            str(value) for row in rows.scalars() for value in vars(row).values()
        ]
        assert stored and not any("@example.com" in value for value in stored)


class TestAtCompany:
    async def test_matches_the_company_key_exactly(self, session) -> None:
        authed, _, company_id = session
        await _import(authed, *_THREE, _line("Edsger", "Acme Labs"))
        known = await _known(authed, company_id)
        assert list(known) == ["Ada", "Grace"]
        assert known["Ada"]["company"] == "Acme, Inc."
        assert known["Ada"]["position"] == "Engineer"
        assert known["Ada"]["connected_on"] == "2024-01-05"
        assert known["Ada"]["person_id"] is None
        assert "email" not in known["Ada"]

    async def test_unknown_company(self, session) -> None:
        authed, _, _ = session
        resp = await authed.get(f"/companies/{uuid.uuid4()}/connections")
        assert resp.status_code == 404


class TestTrack:
    async def test_creates_a_connected_person_once(self, session) -> None:
        authed, _, company_id = session
        await _import(authed, *_THREE)
        ada = (await _known(authed, company_id))["Ada"]

        created = await _track(authed, ada["id"], company_id)
        assert created.status_code == 201, created.text
        person = created.json()
        assert person["name"] == "Ada Example"
        assert person["title"] == "Engineer"
        assert person["status"] == "connected"
        assert person["linkedin_url"] == "https://www.linkedin.com/in/ada/"
        assert person["is_first_degree"] is True
        assert person["email"] is None

        again = await _track(authed, ada["id"], company_id)
        assert again.status_code == 200
        assert again.json()["id"] == person["id"]
        assert (await _known(authed, company_id))["Ada"]["person_id"] == person["id"]
        assert (await authed.get("/people")).json()["total"] == 1

    async def test_without_a_profile_link_the_name_matches(self, session) -> None:
        authed, _, company_id = session
        await _import(authed, *_THREE)
        grace = (await _known(authed, company_id))["Grace"]
        first = await _track(authed, grace["id"], company_id)
        assert first.status_code == 201, first.text
        assert first.json()["linkedin_url"] is None
        assert first.json()["is_first_degree"] is True
        assert (await _track(authed, grace["id"], company_id)).status_code == 200
        assert (await authed.get("/people")).json()["total"] == 1

    async def test_a_saved_profile_is_not_duplicated_across_companies(
        self, session, db: AsyncSession,
    ) -> None:
        authed, user_id, company_id = session
        elsewhere = await _company(db, user_id, "Initech")
        saved = await authed.post(
            "/people", json={"company_id": elsewhere, "linkedin_url": "linkedin.com/in/ada"},
        )
        await _import(authed, *_THREE)
        ada = (await _known(authed, company_id))["Ada"]
        assert ada["person_id"] == saved.json()["id"]
        resp = await _track(authed, ada["id"], company_id)
        assert resp.status_code == 200, resp.text
        assert resp.json()["id"] == saved.json()["id"]

    async def test_with_an_application(self, session, db: AsyncSession) -> None:
        authed, user_id, company_id = session
        other = await _company(db, user_id, "Initech")
        ids = {}
        for company in (company_id, other):
            resp = await authed.post("/applications", json={"company_id": company, "role_title": "Eng"})
            ids[company] = resp.json()["id"]
        await _import(authed, *_THREE)
        ada = (await _known(authed, company_id))["Ada"]

        wrong = await _track(authed, ada["id"], company_id, application_id=ids[other])
        assert wrong.status_code == 422
        right = await _track(authed, ada["id"], company_id, application_id=ids[company_id])
        assert right.json()["application_id"] == ids[company_id]

    async def test_only_at_the_connections_own_company(self, session, db: AsyncSession) -> None:
        authed, user_id, company_id = session
        other = await _company(db, user_id, "Initech")
        await _import(authed, *_THREE)
        ada = (await _known(authed, company_id))["Ada"]
        assert (await _track(authed, ada["id"], other)).status_code == 404
        assert (await _track(authed, str(uuid.uuid4()), company_id)).status_code == 404


class TestFirstDegree:
    async def test_on_every_people_response(self, session) -> None:
        authed, _, company_id = session
        for body in (
            {"name": "Someone", "linkedin_url": "linkedin.com/in/ada"},
            {"name": "grace  example"},
            {"name": "Alan Example"},
        ):
            resp = await authed.post("/people", json={"company_id": company_id, **body})
            assert resp.json()["is_first_degree"] is False
        await _import(authed, *_THREE)

        people = (await authed.get("/people")).json()["items"]
        flags = {person["name"]: person["is_first_degree"] for person in people}
        # Alan is a connection, but at another company and saved without his link.
        assert flags == {"Someone": True, "grace  example": True, "Alan Example": False}
        someone = next(person for person in people if person["name"] == "Someone")
        assert (await authed.get(f"/people/{someone['id']}")).json()["is_first_degree"] is True
        patched = await authed.patch(f"/people/{someone['id']}", json={"notes": "hi"})
        assert patched.json()["is_first_degree"] is True


class TestDiscovery:
    async def test_known_connections_count(self, session, db: AsyncSession) -> None:
        authed, user_id, _ = session
        for index, company in enumerate(["ACME", "Globex GmbH", "Initech"]):
            db.add(DiscoveredJob(
                user_id=uuid.UUID(user_id), source="greenhouse", source_external_id=str(index),
                title="Engineer", company_name=company,
            ))
        await db.commit()
        await _import(authed, *_THREE)

        resp = await authed.get("/discover")
        assert resp.status_code == 200, resp.text
        counts = {job["company_name"]: job["known_connections_count"] for job in resp.json()["items"]}
        assert counts == {"ACME": 2, "Globex GmbH": 1, "Initech": 0}


class TestIsolation:
    async def test_another_users_connections(
        self, db: AsyncSession, user_factory, as_user,
    ) -> None:
        owner = await user_factory()
        other = await user_factory()
        mine = await _company(db, owner["id"], "Acme")
        theirs = await _company(db, other["id"], "Acme")

        async with await as_user(owner) as authed:
            await _import(authed, *_THREE)
            ada = (await _known(authed, mine))["Ada"]

        async with await as_user(other) as authed:
            assert (await authed.get("/linkedin-connections/summary")).json()["count"] == 0
            assert (await authed.get(f"/companies/{mine}/connections")).status_code == 404
            assert await _known(authed, theirs) == {}
            assert (await _track(authed, ada["id"], theirs)).status_code == 404
            assert (await _track(authed, ada["id"], mine)).status_code == 404
            await _import(authed, _line("Edsger", "Acme"))
            assert (await authed.delete("/linkedin-connections")).status_code == 204

        count = await db.scalar(
            select(func.count()).select_from(LinkedInConnection)
            .where(LinkedInConnection.user_id == uuid.UUID(owner["id"])),
        )
        assert count == 3
