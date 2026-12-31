"""Fixtures for the food-log domain: real app, real Postgres, an in-memory object store.

Every test signs in a fresh account and deletes it afterwards; its places, visits, dishes, photo rows and
merges go with it (ON DELETE CASCADE), its counters and auth events are deleted by hand (neither is a foreign
key to the user).
"""
from __future__ import annotations

import functools
import uuid
from collections.abc import AsyncIterator, Callable, Awaitable, Iterator

import anthropic
import httpx2
import pytest
import pytest_asyncio
from extraction_support import FakeClaude
from food_log_support import PASSWORD, FakeStorage, SignedIn
from httpx import ASGITransport, AsyncClient
from platform_shared.extraction import ExtractionService
from platform_shared.extraction.backoff import throttle
from platform_shared.testing.factories import hash_test_password
from sqlalchemy import delete, text

from app.core import storage as storage_module
from app.core.extraction_constants import EXTRACTION_MODEL
from app.db.session import unit_of_work
from app.main import app
from app.models.user.user import User
from app.services.extraction import extraction_client
from app.services.food_log import daily_cap_service


@pytest.fixture()
def storage() -> FakeStorage:
    """Every ``get_storage()`` in the process (routes, account deletion, the sweep) answers with this."""
    fake = FakeStorage()
    storage_module._client = fake  # type: ignore[assignment]
    yield fake
    storage_module.reset_client_cache()


@pytest.fixture()
def claude(monkeypatch: pytest.MonkeyPatch) -> Iterator[FakeClaude]:
    """The extractor talks to this fake through the real SDK and the shared ExtractionService."""
    fake = FakeClaude()
    real_client = anthropic.AsyncAnthropic
    mocked_http = httpx2.AsyncClient(transport=httpx2.MockTransport(fake.handle))
    monkeypatch.setattr(anthropic, "AsyncAnthropic", functools.partial(real_client, http_client=mocked_http))
    monkeypatch.setattr(
        extraction_client,
        "_extraction",
        ExtractionService(api_key="test-key-not-real", model=EXTRACTION_MODEL, timeout_seconds=5.0),
    )
    yield fake
    # A 429 pauses every Anthropic call in the process; no test may leave that behind for the next.
    throttle.consecutive_429s = 0
    throttle.resume_at = 0.0


@pytest_asyncio.fixture()
async def http(storage: FakeStorage) -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client


async def _make_user() -> User:
    user = User(
        id=uuid.uuid4(),
        email=f"fl-{uuid.uuid4().hex[:12]}@example.com",
        hashed_password=hash_test_password(PASSWORD),
        is_active=True,
        is_verified=True,
        is_superuser=False,
    )
    async with unit_of_work() as db:
        db.add(user)
    return user


async def _delete_user(user: User) -> None:
    async with unit_of_work() as db:
        await db.execute(text("DELETE FROM auth_events WHERE user_id = :uid"), {"uid": user.id})
        await daily_cap_service.delete_for_user(db, user.id)
        await db.execute(delete(User).where(User.id == user.id))


async def _sign_in(http: AsyncClient, user: User) -> SignedIn:
    response = await http.post("/auth/jwt/login", data={"username": user.email, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return SignedIn(user=user, headers={"Authorization": f"Bearer {response.json()['access_token']}"})


@pytest_asyncio.fixture()
async def new_user(http: AsyncClient) -> AsyncIterator[Callable[[], Awaitable[SignedIn]]]:
    """Signs in a fresh account on each call; every one is deleted at the end of the test."""
    made: list[User] = []

    async def create() -> SignedIn:
        user = await _make_user()
        made.append(user)
        return await _sign_in(http, user)

    yield create
    for user in made:
        await _delete_user(user)


@pytest_asyncio.fixture()
async def owner(new_user: Callable[[], Awaitable[SignedIn]]) -> SignedIn:
    return await new_user()


@pytest_asyncio.fixture()
async def stranger(new_user: Callable[[], Awaitable[SignedIn]]) -> SignedIn:
    return await new_user()
