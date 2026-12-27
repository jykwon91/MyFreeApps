"""Tenant isolation: user A cannot see user B's data across all smoke endpoints.

Phase 1: both users have no data, so both see empty responses.
Phase 2 will add: user A creates data, user B still cannot see it.

Note on paths: the FastAPI app is mounted with root_path="/api" for production
(Caddy strips the /api prefix before forwarding). In tests the client calls
paths WITHOUT the /api prefix — they hit the app directly at the registered
route paths.
"""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.company.company import Company


SMOKE_ENDPOINTS = [
    ("/profile", "profile"),
    ("/applications", "items"),
    ("/companies", "items"),
    ("/integrations", "items"),
    ("/people", "items"),
]


@pytest.mark.asyncio
async def test_unauthenticated_requests_rejected(client: AsyncClient) -> None:
    """All protected endpoints return 401 without a bearer token."""
    for endpoint, _ in SMOKE_ENDPOINTS:
        resp = await client.get(endpoint)
        assert resp.status_code == 401, f"{endpoint} should require auth"


@pytest.mark.asyncio
async def test_user_a_sees_own_profile(client: AsyncClient, user_factory, as_user) -> None:
    """GET /profile lazily creates a profile row and returns a ProfileResponse.

    Phase 2: profile is no longer nullable — the endpoint creates one on first
    access so new users always get a 200 with an empty-but-valid profile object.
    """
    user_a = await user_factory()
    async with await as_user(user_a) as authed_a:
        resp = await authed_a.get("/profile")
    assert resp.status_code == 200
    body = resp.json()
    # Profile is always present (lazy create), user_id must match user A.
    assert body["user_id"] == user_a["id"]
    # Nullable fields default to None / empty on first creation.
    assert body["summary"] is None
    assert body["locations"] == []


@pytest.mark.asyncio
async def test_user_a_sees_empty_applications(client: AsyncClient, user_factory, as_user) -> None:
    user_a = await user_factory()
    async with await as_user(user_a) as authed_a:
        resp = await authed_a.get("/applications")
    assert resp.status_code == 200
    body = resp.json()
    assert body["items"] == []
    assert body["total"] == 0


@pytest.mark.asyncio
async def test_user_a_sees_empty_companies(client: AsyncClient, user_factory, as_user) -> None:
    user_a = await user_factory()
    async with await as_user(user_a) as authed_a:
        resp = await authed_a.get("/companies")
    assert resp.status_code == 200
    body = resp.json()
    assert body["items"] == []
    assert body["total"] == 0


@pytest.mark.asyncio
async def test_user_a_sees_empty_integrations(client: AsyncClient, user_factory, as_user) -> None:
    user_a = await user_factory()
    async with await as_user(user_a) as authed_a:
        resp = await authed_a.get("/integrations")
    assert resp.status_code == 200
    assert resp.json()["items"] == []


@pytest.mark.asyncio
async def test_company_research_404_for_unknown(client: AsyncClient, user_factory, as_user) -> None:
    user_a = await user_factory()
    nonexistent_id = str(uuid.uuid4())
    async with await as_user(user_a) as authed_a:
        resp = await authed_a.get(f"/companies/{nonexistent_id}/research")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_two_users_both_see_empty_data(
    client: AsyncClient, user_factory, as_user
) -> None:
    """User A and User B both see empty data — foundation for Phase 2 isolation tests."""
    user_a = await user_factory()
    user_b = await user_factory()

    async with await as_user(user_a) as authed_a:
        resp_a_apps = await authed_a.get("/applications")
        resp_a_companies = await authed_a.get("/companies")

    async with await as_user(user_b) as authed_b:
        resp_b_apps = await authed_b.get("/applications")
        resp_b_companies = await authed_b.get("/companies")

    assert resp_a_apps.json()["items"] == []
    assert resp_b_apps.json()["items"] == []
    assert resp_a_companies.json()["items"] == []
    assert resp_b_companies.json()["items"] == []


@pytest.mark.asyncio
async def test_another_users_people_are_invisible_and_untouchable(
    db: AsyncSession, user_factory, as_user,
) -> None:
    owner = await user_factory()
    other = await user_factory()
    company = Company(user_id=uuid.UUID(owner["id"]), name="Acme")
    mine = Company(user_id=uuid.UUID(other["id"]), name="Globex")
    db.add_all([company, mine])
    await db.commit()

    async with await as_user(owner) as authed:
        application = await authed.post(
            "/applications", json={"company_id": str(company.id), "role_title": "Engineer"},
        )
        application_id = application.json()["id"]
        saved = await authed.post("/people", json={
            "company_id": str(company.id), "name": "Ada",
            "linkedin_url": "linkedin.com/in/ada",
        })
        person_url = f"/people/{saved.json()['id']}"
        overdue = {"status": "requested", "next_follow_up_on": "2020-01-01"}
        assert (await authed.patch(person_url, json=overdue)).status_code == 200

    async with await as_user(other) as authed:
        for query in (
            "", f"?company_id={company.id}", f"?application_id={application_id}",
            "?status=requested", "?due=true",
        ):
            assert (await authed.get(f"/people{query}")).json()["items"] == []
        assert (await authed.get(person_url)).status_code == 404
        assert (await authed.patch(person_url, json={"name": "Taken"})).status_code == 404
        # A stale version is no way in either: not found, with nothing of theirs in the answer (no 409 "current").
        stale = await authed.patch(person_url, json={"name": "Taken", "expected_updated_at": saved.json()["updated_at"]})
        assert stale.status_code == 404
        assert "Ada" not in stale.text and "current" not in stale.text
        assert (await authed.delete(person_url)).status_code == 404
        # Neither the owner's company nor their application can be attached to.
        foreign = {"company_id": str(company.id), "name": "X"}
        assert (await authed.post("/people", json=foreign)).status_code == 422
        borrowed = {"company_id": str(mine.id), "application_id": application_id, "name": "X"}
        assert (await authed.post("/people", json=borrowed)).status_code == 422
        # The same profile is a different person to a different user.
        same = {"company_id": str(mine.id), "linkedin_url": "linkedin.com/in/ada"}
        assert (await authed.post("/people", json=same)).status_code == 201

    async with await as_user(owner) as authed:
        assert (await authed.get(person_url)).json()["name"] == "Ada"
