"""Phone sign-in through the real app and database, for the single operator account."""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from platform_shared.testing.factories import hash_test_password
from sqlalchemy import delete, select, text

from app.db.session import unit_of_work
from app.main import app
from app.models.user.refresh_session import RefreshSession
from app.models.user.user import User

_ME = "/users/me"
_PASSWORD = "operator-password-12345"


@pytest_asyncio.fixture()
async def http() -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client


@pytest_asyncio.fixture()
async def operator() -> AsyncIterator[User]:
    """The signed-in account; deleted at the end, with its phone sessions (ON DELETE CASCADE) and audit events."""
    user = User(
        id=uuid.uuid4(),
        email=f"phone-{uuid.uuid4().hex[:12]}@example.com",
        hashed_password=hash_test_password(_PASSWORD),
        is_active=True,
        is_verified=True,
        is_superuser=False,
    )
    async with unit_of_work() as db:
        db.add(user)
    try:
        yield user
    finally:
        async with unit_of_work() as db:
            # auth_events.user_id is not a foreign key, so deleting the user would leave these behind.
            await db.execute(text("DELETE FROM auth_events WHERE user_id = :uid"), {"uid": user.id})
            await db.execute(delete(User).where(User.id == user.id))


async def _sign_in(http: AsyncClient, user: User, device_name: str = "Phone") -> dict:
    response = await http.post(
        "/auth/mobile/login",
        json={"email": user.email, "password": _PASSWORD, "device_name": device_name},
    )
    assert response.status_code == 200, response.text
    return response.json()


def _bearer(tokens: dict) -> dict[str, str]:
    return {"Authorization": f"Bearer {tokens['access_token']}"}


async def _refresh(http: AsyncClient, token: str):
    return await http.post("/auth/mobile/refresh", json={"refresh_token": token})


@pytest.mark.asyncio
async def test_a_phone_signs_in_refreshes_and_reaches_a_protected_route(http: AsyncClient, operator: User) -> None:
    tokens = await _sign_in(http, operator)
    assert (await http.get(_ME, headers=_bearer(tokens))).status_code == 200

    refreshed = await _refresh(http, tokens["refresh_token"])
    assert refreshed.status_code == 200
    assert (await http.get(_ME, headers=_bearer(refreshed.json()))).status_code == 200
    assert refreshed.json()["refresh_token"] != tokens["refresh_token"]


@pytest.mark.asyncio
async def test_a_stolen_token_ends_the_session(http: AsyncClient, operator: User) -> None:
    stolen = (await _sign_in(http, operator))["refresh_token"]
    owners = (await _refresh(http, stolen)).json()["refresh_token"]
    assert (await _refresh(http, stolen)).status_code == 200  # the thief gets in

    refused = await _refresh(http, owners)
    assert refused.status_code == 401
    assert refused.json()["detail"] == "refresh_invalid"
    # Anyone still holding this session is out too.
    assert (await _refresh(http, stolen)).status_code == 401


@pytest.mark.asyncio
async def test_signing_out_ends_the_session(http: AsyncClient, operator: User) -> None:
    tokens = await _sign_in(http, operator)
    response = await http.post("/auth/mobile/logout", json={"refresh_token": tokens["refresh_token"]})
    assert response.status_code == 204
    assert (await _refresh(http, tokens["refresh_token"])).status_code == 401


@pytest.mark.asyncio
async def test_devices_are_listed_and_one_can_be_removed(http: AsyncClient, operator: User) -> None:
    phone = await _sign_in(http, operator, "Phone")
    tablet = await _sign_in(http, operator, "Tablet")

    listed = await http.get("/auth/mobile/sessions", headers=_bearer(phone))
    assert {row["device_name"] for row in listed.json()} == {"Phone", "Tablet"}

    path = f"/auth/mobile/sessions/{tablet['session_id']}"
    assert (await http.delete(path, headers=_bearer(phone))).status_code == 204
    assert (await _refresh(http, tablet["refresh_token"])).status_code == 401


@pytest.mark.asyncio
async def test_a_login_with_a_wrong_password_creates_no_session(http: AsyncClient, operator: User) -> None:
    response = await http.post(
        "/auth/mobile/login", json={"email": operator.email, "password": "wrong-password-here"},
    )
    assert response.status_code == 400
    async with unit_of_work() as db:
        rows = await db.execute(select(RefreshSession).where(RefreshSession.user_id == operator.id))
        assert rows.first() is None
