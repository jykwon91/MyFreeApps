"""Sign-up refuses a disposable inbox: each account carries its own AI budget.

Real route, real database: the refusal is a 422 on the email field, and no user row is written.
"""
from collections.abc import AsyncGenerator
from unittest.mock import AsyncMock, patch

import pytest
import pytest_asyncio
from app.core.rate_limit import check_register_rate_limit
from app.db.session import get_db
from app.main import app
from app.models.user.user import User
from httpx import ASGITransport, AsyncClient
from platform_shared.schemas.registration_email import DISPOSABLE_EMAIL_REJECTED_MESSAGE
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

_PASSWORD = "Correct-Horse-Battery-9"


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


async def _users(db: AsyncSession) -> int:
    return (await db.execute(select(func.count()).select_from(User))).scalar_one()


@pytest.mark.parametrize("email", ["someone@mailinator.com", "Someone@Guerrillamail.COM", "alias@jason.33mail.com"])
async def test_a_disposable_address_cannot_register(client: AsyncClient, db: AsyncSession, email: str) -> None:
    send = AsyncMock()
    with patch("app.core.auth.send_verification_email", send):
        response = await client.post("/auth/register", json={"email": email, "password": _PASSWORD})
    assert response.status_code == 422, response.text
    [error] = response.json()["detail"]
    assert (error["loc"], error["msg"]) == (["body", "email"], DISPOSABLE_EMAIL_REJECTED_MESSAGE)
    send.assert_not_awaited()
    assert await _users(db) == 0


async def test_a_permanent_address_still_registers(client: AsyncClient, db: AsyncSession) -> None:
    with (
        patch("app.core.auth.send_verification_email", AsyncMock()),
        patch("platform_shared.auth.user_manager.is_password_pwned", new_callable=AsyncMock, return_value=False),
    ):
        response = await client.post("/auth/register", json={"email": "jane@example.com", "password": _PASSWORD})
    assert response.status_code == 201, response.text
    assert await _users(db) == 1
