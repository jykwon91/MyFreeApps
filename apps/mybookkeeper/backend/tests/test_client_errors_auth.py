"""``POST /errors`` through this app's real sign-in chain, on its real database.

A report with a token the server would refuse anywhere else (expired, a user
who can't sign in, a phone session that was signed out) is stored as signed
out, not refused: the error still gets seen. Every app with a phone has this file
(``test_app_conformance.py`` keeps the tests identical).

App-specific: MyBookkeeper's unit tests run the app on an empty in-memory SQLite,
so ``http`` binds the app's own sessions to ``MBK_TEST_POSTGRES_URL`` (a migrated
Postgres, as in the other ``*_postgres`` tests) and the file skips without it.
"""
from __future__ import annotations

import os
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from datetime import datetime, timezone

import pytest
import pytest_asyncio
from fastapi_users.jwt import generate_jwt
from httpx import ASGITransport, AsyncClient
from platform_shared.testing.scrub_proof_marker import scrub_proof_marker
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import create_async_engine

from app.api import client_errors
from app.core.auth import get_jwt_strategy
from app.db.session import AsyncSessionLocal, engine, unit_of_work
from app.main import app
from app.models.system.client_error_report import ClientErrorReport
from app.models.user.user import User

_ERRORS_PATH = "/errors"
_MakeUser = Callable[..., Awaitable[User]]
_POSTGRES_URL = os.environ.get("MBK_TEST_POSTGRES_URL")

pytestmark = pytest.mark.skipif(not _POSTGRES_URL, reason="MBK_TEST_POSTGRES_URL isn't set")


@pytest_asyncio.fixture()
async def http() -> AsyncIterator[AsyncClient]:
    """The app over ASGI, its sessions on the migrated Postgres. Set up first and torn down last."""
    postgres = create_async_engine(_POSTGRES_URL or "")
    AsyncSessionLocal.configure(bind=postgres)
    client_errors.limits.reset()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            yield client
    finally:
        client_errors.limits.reset()
        AsyncSessionLocal.configure(bind=engine)
        await postgres.dispose()


@pytest_asyncio.fixture()
async def make_user(http: AsyncClient) -> AsyncIterator[_MakeUser]:
    """Stores a user with the given flags; deletes them, and their reports with them, at the end."""
    created: list[uuid.UUID] = []

    async def _make(*, is_active: bool = True, is_verified: bool = True) -> User:
        user = User(
            id=uuid.uuid4(),
            email=f"client-errors-{uuid.uuid4().hex[:12]}@example.com",
            hashed_password="$2b$12$fakehashfortestingonly1234",
            is_active=is_active,
            is_verified=is_verified,
            is_superuser=False,
        )
        async with unit_of_work() as db:
            db.add(user)
        created.append(user.id)
        return user

    yield _make
    async with unit_of_work() as db:
        await db.execute(delete(User).where(User.id.in_(created)))


async def _send(http: AsyncClient, token: str | None) -> str:
    """Sends a report with a unique message, and returns the message."""
    marker = scrub_proof_marker("auth-chain")
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    response = await http.post(
        _ERRORS_PATH, json={"platform": "ios", "kind": "handled", "message": marker}, headers=headers,
    )
    assert response.status_code == 204, response.text
    return marker


async def _stored_user_id(marker: str) -> uuid.UUID | None:
    """The user the report was stored under. Deletes it, so nothing is left behind."""
    async with unit_of_work() as db:
        [user_id] = (await db.execute(
            select(ClientErrorReport.user_id).where(ClientErrorReport.message == marker)
        )).scalars().all()
        await db.execute(delete(ClientErrorReport).where(ClientErrorReport.message == marker))
    return user_id


async def test_a_valid_token_ties_the_report_to_the_user(http: AsyncClient, make_user: _MakeUser) -> None:
    user = await make_user()
    token = await get_jwt_strategy().write_token(user)
    assert await _stored_user_id(await _send(http, token)) == user.id


async def test_no_token_is_stored_signed_out(http: AsyncClient) -> None:
    assert await _stored_user_id(await _send(http, None)) is None


async def test_an_expired_token_is_stored_signed_out(http: AsyncClient, make_user: _MakeUser) -> None:
    user = await make_user()
    strategy = get_jwt_strategy()
    expired = generate_jwt({"sub": str(user.id), "aud": strategy.token_audience}, strategy.encode_key, -60)
    assert await _stored_user_id(await _send(http, expired)) is None


@pytest.mark.parametrize(("is_active", "is_verified"), [(False, True), (True, False)], ids=["inactive", "unverified"])
async def test_a_user_who_cant_sign_in_is_stored_signed_out(
    http: AsyncClient, make_user: _MakeUser, is_active: bool, is_verified: bool,
) -> None:
    user = await make_user(is_active=is_active, is_verified=is_verified)
    token = await get_jwt_strategy().write_token(user)
    assert await _stored_user_id(await _send(http, token)) is None


async def test_a_phone_token_whose_session_was_signed_out_is_stored_signed_out(http: AsyncClient, make_user: _MakeUser) -> None:
    user = await make_user()
    token = await get_jwt_strategy().write_session_token(
        user, auth_time=datetime.now(timezone.utc), session_id=uuid.uuid4(),
    )
    assert await _stored_user_id(await _send(http, token)) is None
