"""Fixtures for the capture domain: real app, real Postgres, only Anthropic's HTTP mocked.

Every test signs in a fresh account and deletes it afterwards; its lists, entries
and corrections go with it (ON DELETE CASCADE), and its auth events are deleted by
hand (``auth_events.user_id`` is not a foreign key).
"""
from __future__ import annotations

import functools
import uuid
from collections.abc import AsyncIterator

import anthropic
import httpx2
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from platform_shared.core.tracked_task import drain_tracked
from platform_shared.extraction import ExtractionService
from platform_shared.repositories import review_account_repo
from platform_shared.testing.factories import hash_test_password
from quick_list_support import PASSWORD, FakeClaude, SignedIn
from sqlalchemy import delete, text

from app.core.categorizer_constants import CATEGORIZER_MODEL
from app.db.session import unit_of_work
from app.main import app
from app.models.user.user import User
from app.services.categorizer import categorizer_client, daily_cap_service


@pytest.fixture()
def claude(monkeypatch: pytest.MonkeyPatch) -> FakeClaude:
    """The categorizer talks to this fake through the real SDK and shared ExtractionService."""
    fake = FakeClaude()
    real_client = anthropic.AsyncAnthropic
    mocked_http = httpx2.AsyncClient(transport=httpx2.MockTransport(fake.handle))
    monkeypatch.setattr(anthropic, "AsyncAnthropic", functools.partial(real_client, http_client=mocked_http))
    monkeypatch.setattr(
        categorizer_client,
        "_extraction",
        ExtractionService(api_key="test-key-not-real", model=CATEGORIZER_MODEL, timeout_seconds=5.0),
    )
    return fake


@pytest_asyncio.fixture()
async def http() -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client
    # Background categorizer work from this test finishes before its user is deleted.
    await drain_tracked()


async def _make_user(*, superuser: bool = True) -> User:
    user = User(
        id=uuid.uuid4(),
        email=f"ql-{uuid.uuid4().hex[:12]}@example.com",
        hashed_password=hash_test_password(PASSWORD),
        is_active=True,
        is_verified=True,
        is_superuser=superuser,
    )
    async with unit_of_work() as db:
        db.add(user)
    return user


async def _delete_user(user: User) -> None:
    await drain_tracked()
    async with unit_of_work() as db:
        await db.execute(text("DELETE FROM auth_events WHERE user_id = :uid"), {"uid": user.id})
        await db.execute(delete(User).where(User.id == user.id))
        await daily_cap_service.delete_for_user(db, user.id)


async def _sign_in(http: AsyncClient, user: User) -> SignedIn:
    response = await http.post("/auth/jwt/login", data={"username": user.email, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return SignedIn(user=user, headers={"Authorization": f"Bearer {response.json()['access_token']}"})


@pytest_asyncio.fixture()
async def owner(http: AsyncClient) -> AsyncIterator[SignedIn]:
    user = await _make_user()
    try:
        yield await _sign_in(http, user)
    finally:
        await _delete_user(user)


@pytest_asyncio.fixture()
async def reviewer(http: AsyncClient) -> AsyncIterator[SignedIn]:
    """A signed-in review account (marked in ``review_account``), so it gets the lower daily cap."""
    user = await _make_user(superuser=False)
    async with unit_of_work() as db:
        await review_account_repo.mark(db, user.id)
    try:
        yield await _sign_in(http, user)
    finally:
        await _delete_user(user)


@pytest_asyncio.fixture()
async def stranger(http: AsyncClient) -> AsyncIterator[SignedIn]:
    """A second account, to prove nothing crosses between users."""
    user = await _make_user()
    try:
        yield await _sign_in(http, user)
    finally:
        await _delete_user(user)
