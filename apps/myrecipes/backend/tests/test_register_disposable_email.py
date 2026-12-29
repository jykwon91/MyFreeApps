"""Sign-up refuses a disposable inbox: each account carries its own AI budget.

A permanent address registering is covered by every test that signs a user up.
"""
import pytest
from app.models.user.user import User
from httpx import AsyncClient
from platform_shared.testing.disposable_signup import DISPOSABLE_SIGNUP_ADDRESSES, assert_disposable_signup_refused
from sqlalchemy.ext.asyncio import AsyncSession


@pytest.mark.parametrize("email", DISPOSABLE_SIGNUP_ADDRESSES)
async def test_a_disposable_address_cannot_register(client: AsyncClient, db: AsyncSession, email: str) -> None:
    await assert_disposable_signup_refused(client, db, User, email)
