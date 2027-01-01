"""Fixtures for the public order API tests."""
from __future__ import annotations

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.testing.factories import hash_test_password

from app.models.user.user import User


@pytest_asyncio.fixture
async def auth_client(client: AsyncClient, db: AsyncSession) -> AsyncClient:
    """Owner-auth client -- used to create drops + menu items, NOT to place orders."""
    TEST_EMAIL = "public-orders-test@example.com"
    TEST_PASSWORD = "testpassword123!"

    result = await db.execute(select(User).where(User.email == TEST_EMAIL))
    user = result.scalar_one_or_none()
    if user is None:
        user = User(
            email=TEST_EMAIL,
            hashed_password=hash_test_password(TEST_PASSWORD),
            is_verified=True,
            is_active=True,
        )
        db.add(user)
        await db.commit()

    resp = await client.post(
        "/auth/jwt/login",
        data={"username": TEST_EMAIL, "password": TEST_PASSWORD},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    if resp.status_code != 200:
        pytest.fail(f"Auth failed: {resp.status_code} {resp.text}")
    token = resp.json().get("access_token", "")
    client.headers["Authorization"] = f"Bearer {token}"
    return client
