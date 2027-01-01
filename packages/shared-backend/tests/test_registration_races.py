"""Two sign-ups at once for one address leave one account, which can sign in."""
import asyncio
from collections.abc import AsyncIterator
from unittest.mock import patch

import pytest
import pytest_asyncio
from fastapi_users.db import SQLAlchemyUserDatabase
from fastapi_users.exceptions import UserAlreadyExists
from fastapi_users.schemas import BaseUserCreate
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from tests.real_auth_stack import PASSWORD, RealAuthStack, StackUser, _Manager, make_stack


@pytest_asyncio.fixture
async def stack() -> AsyncIterator[RealAuthStack]:
    async with make_stack(pool_size=5) as made:
        yield made


async def _register(stack: RealAuthStack, email: str) -> StackUser:
    async with stack.sessions() as db:
        manager = _Manager(SQLAlchemyUserDatabase(db, StackUser))
        return await manager.create(BaseUserCreate(email=email, password=PASSWORD, is_verified=True))


async def _stored_emails(stack: RealAuthStack) -> list[str]:
    async with stack.sessions() as db:
        return list(await db.scalars(select(StackUser.email)))


async def test_the_address_is_stored_in_lowercase(stack: RealAuthStack) -> None:
    await _register(stack, "Jane.Doe@Example.com")

    assert await _stored_emails(stack) == ["jane.doe@example.com"]
    assert await stack.jwt_login("Jane.Doe@Example.com") is not None


@pytest.mark.parametrize("twin", ["jane@example.com", "JANE@example.com"], ids=["same", "other capitals"])
async def test_two_signups_at_once_leave_one_account(stack: RealAuthStack, twin: str) -> None:
    """Both look the address up before either has stored it."""
    both_looked = asyncio.Barrier(2)
    look_up = SQLAlchemyUserDatabase.get_by_email

    async def look_up_together(self: SQLAlchemyUserDatabase, email: str) -> StackUser | None:
        found = await look_up(self, email)
        await both_looked.wait()
        return found

    with patch.object(SQLAlchemyUserDatabase, "get_by_email", look_up_together):
        results = await asyncio.gather(
            _register(stack, "jane@example.com"), _register(stack, twin), return_exceptions=True,
        )

    assert sorted(type(result).__name__ for result in results) == ["StackUser", UserAlreadyExists.__name__]
    assert await _stored_emails(stack) == ["jane@example.com"]
    assert await stack.jwt_login("jane@example.com") is not None


async def test_any_other_database_error_is_still_raised(stack: RealAuthStack) -> None:
    """An app's own set-up after the account is stored must not read as "address taken"."""
    clash = IntegrityError("INSERT", {}, Exception("another table's constraint"))

    with (
        patch.object(_Manager, "on_after_register", side_effect=clash),
        pytest.raises(IntegrityError),
    ):
        await _register(stack, "jane@example.com")
