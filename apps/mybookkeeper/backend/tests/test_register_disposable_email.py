"""Sign-up refuses a disposable inbox: each account carries its own AI budget.

A permanent address registering is covered by every test that signs a user up.
"""
from collections.abc import AsyncGenerator

import pytest
import pytest_asyncio
from app.core.rate_limit import check_register_rate_limit
from app.db.session import get_db
from app.main import app
from app.models.user.user import User
from httpx import ASGITransport, AsyncClient
from platform_shared.testing.disposable_signup import DISPOSABLE_SIGNUP_ADDRESSES, assert_disposable_signup_refused
from sqlalchemy.ext.asyncio import AsyncSession


@pytest_asyncio.fixture
async def client(db: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    async def _test_db() -> AsyncGenerator[AsyncSession, None]:
        yield db

    app.dependency_overrides[check_register_rate_limit] = lambda: None
    app.dependency_overrides[get_db] = _test_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            yield ac
    finally:
        app.dependency_overrides.pop(check_register_rate_limit, None)
        app.dependency_overrides.pop(get_db, None)


@pytest.mark.parametrize("email", DISPOSABLE_SIGNUP_ADDRESSES)
async def test_a_disposable_address_cannot_register(client: AsyncClient, db: AsyncSession, email: str) -> None:
    await assert_disposable_signup_refused(client, db, User, email)
