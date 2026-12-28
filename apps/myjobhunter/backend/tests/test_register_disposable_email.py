"""Sign-up refuses a disposable inbox: each account carries its own daily AI budget.

Real route, real database: the refusal is a 422 on the email field, and no user row is written.
"""
from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from platform_shared.schemas.registration_email import DISPOSABLE_EMAIL_REJECTED_MESSAGE
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user.user import User

_PASSWORD = "Correct-Horse-Battery-9"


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
    with patch("app.core.auth.send_verification_email", AsyncMock()):
        response = await client.post("/auth/register", json={"email": "jane@example.com", "password": _PASSWORD})
    assert response.status_code == 201, response.text
    assert await _users(db) == 1
