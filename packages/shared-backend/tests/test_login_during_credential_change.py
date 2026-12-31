"""A sign-in still being checked when the password or 2FA changes gets no session.

The change ends every session by moving the cutoff. A sign-in that passed against the
old password would otherwise be stamped after it, and outlive the change.
"""
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import AbstractContextManager
from typing import Any
from unittest.mock import patch

import pytest
import pytest_asyncio
from fastapi_users.db import SQLAlchemyUserDatabase
from fastapi_users.password import PasswordHelper
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
from pwdlib.hashers.bcrypt import BcryptHasher

from platform_shared.auth.user_manager import PlatformBaseUserManager
from platform_shared.core.auth_events import AuthEventType
from platform_shared.services.account_guard_service import AccountGuardService
from platform_shared.services.refresh_session_service import RefreshSessionService
from tests.real_auth_stack import (
    PASSWORD,
    SECRET,
    RealAuthStack,
    StackUser,
    current_code,
    make_stack,
)

NEW_PASSWORD = "a-brand-new-password"
# The cheapest bcrypt and argon2 settings: these tests check who writes the hash, not its strength.
_OLD_HASHER = BcryptHasher(rounds=4)
_UPGRADING_HELPER = PasswordHelper(
    PasswordHash((Argon2Hasher(time_cost=1, memory_cost=8, parallelism=1), _OLD_HASHER)),
)


class _UpgradingManager(PlatformBaseUserManager):
    """Stores passwords under argon2, and upgrades a bcrypt one when it is used."""

    reset_password_token_secret = SECRET
    verification_token_secret = SECRET
    hibp_enabled = False

    def __init__(self, user_db: Any) -> None:
        super().__init__(user_db)
        # After the parent: another test's install_fast_password_helper patches its __init__.
        self.password_helper = _UPGRADING_HELPER


@pytest_asyncio.fixture
async def stack() -> AsyncIterator[RealAuthStack]:
    async with make_stack(pool_size=5, check_tokens=True) as made:
        yield made


async def _reset_password(stack: RealAuthStack, user_id: Any) -> None:
    """What ``/auth/reset-password`` does once its token is accepted."""
    async with stack.sessions() as db:
        manager = _UpgradingManager(SQLAlchemyUserDatabase(db, StackUser))
        await manager._update(await db.get(StackUser, user_id), {"password": NEW_PASSWORD})


def _just_before(step: str, change: Callable[[], Awaitable[object]]) -> AbstractContextManager[Any]:
    """Run ``change`` once, after the password or code was checked and before ``step`` saves that."""
    original = getattr(AccountGuardService, step)
    ran: list[bool] = []

    async def changed_first(self: AccountGuardService, *args: Any, **kwargs: Any) -> Any:
        if not ran:
            ran.append(True)
            await change()
        return await original(self, *args, **kwargs)

    return patch.object(AccountGuardService, step, changed_first)


async def _login_failures(stack: RealAuthStack, user: StackUser) -> list[Any]:
    return [
        event.event_metadata["reason"]
        for event in await stack.stored_events(user.id)
        if event.event_type == AuthEventType.LOGIN_FAILURE
    ]


@pytest.mark.parametrize("path", ["/auth/mobile/login", "/auth/totp/login"])
async def test_a_login_with_the_old_password_ends_with_the_reset(stack: RealAuthStack, path: str) -> None:
    user = await stack.add_user(failed_login_count=2)

    with _just_before("record_password_attempt", lambda: _reset_password(stack, user.id)):
        resp = await stack.client.post(path, json={"email": user.email, "password": PASSWORD})

    assert (resp.status_code, resp.json()["detail"]) == (400, "LOGIN_BAD_CREDENTIALS")
    assert await stack.stored_refresh_sessions(user.id) == []
    assert await _login_failures(stack, user) == ["credentials_changed"]
    # The password was right when it was typed: not a guess, and not a finished login.
    assert (await stack.stored_user(user.id)).failed_login_count == 2


async def test_the_plain_jwt_login_ends_with_the_reset_too(stack: RealAuthStack) -> None:
    user = await stack.add_user()

    with _just_before("record_password_attempt", lambda: _reset_password(stack, user.id)):
        assert await stack.jwt_login(user.email) is None


async def test_a_password_only_login_ends_when_2fa_is_turned_on(stack: RealAuthStack) -> None:
    user = await stack.add_user()
    secret, _ = await stack.totp.setup_totp(user.id)

    with _just_before(
        "record_password_attempt", lambda: stack.totp.confirm_totp(user.id, current_code(secret)),
    ):
        resp = await stack.client.post("/auth/mobile/login", json={"email": user.email, "password": PASSWORD})

    assert resp.status_code == 400
    assert await stack.stored_refresh_sessions(user.id) == []


async def test_a_login_waiting_on_its_2fa_code_ends_with_the_reset(stack: RealAuthStack) -> None:
    user, secret, _ = await stack.add_user_with_2fa(failed_login_count=2)

    with _just_before("record_code_attempt", lambda: _reset_password(stack, user.id)):
        resp = await stack.client.post(
            "/auth/mobile/login",
            json={"email": user.email, "password": PASSWORD, "totp_code": current_code(secret)},
        )

    assert (resp.status_code, resp.json()["detail"]) == (400, "LOGIN_BAD_CREDENTIALS")
    assert await stack.stored_refresh_sessions(user.id) == []
    assert (await stack.stored_user(user.id)).failed_login_count == 2


async def test_a_phone_session_starting_during_the_reset_is_refused(stack: RealAuthStack) -> None:
    """The password was checked and the login recorded; only the session is left to store."""
    user = await stack.add_user()
    issue = RefreshSessionService.issue

    async def reset_first(self: RefreshSessionService, *args: Any, **kwargs: Any) -> Any:
        await _reset_password(stack, user.id)
        return await issue(self, *args, **kwargs)

    with patch.object(RefreshSessionService, "issue", reset_first):
        resp = await stack.client.post("/auth/mobile/login", json={"email": user.email, "password": PASSWORD})

    assert (resp.status_code, resp.json()["detail"]) == (400, "LOGIN_BAD_CREDENTIALS")
    assert await stack.stored_refresh_sessions(user.id) == []
    assert await _login_failures(stack, user) == ["credentials_changed"]


async def test_the_old_password_no_longer_confirms_a_sensitive_change(stack: RealAuthStack) -> None:
    user = await stack.add_user()
    stack.signed_in = user.id

    with _just_before("record_password_attempt", lambda: _reset_password(stack, user.id)):
        resp = await stack.client.request(
            "DELETE", "/users/me", json={"password": PASSWORD, "confirm_email": user.email},
        )

    assert resp.status_code == 401
    assert await stack.stored_user(user.id) is not None


async def _upgrading_login(stack: RealAuthStack, user: StackUser, password: str) -> bool:
    async with stack.sessions() as db:
        manager = _UpgradingManager(SQLAlchemyUserDatabase(db, StackUser))
        credentials: Any = type("Credentials", (), {"username": user.email, "password": password})
        return await manager.authenticate(credentials) is not None


async def _user_with_an_old_hash(stack: RealAuthStack) -> StackUser:
    user = await stack.add_user()
    await stack.set_lockout(user.id, hashed_password=_OLD_HASHER.hash(PASSWORD))
    return user


async def test_a_login_upgrades_an_old_hash(stack: RealAuthStack) -> None:
    user = await _user_with_an_old_hash(stack)

    assert await _upgrading_login(stack, user, PASSWORD)

    assert (await stack.stored_user(user.id)).hashed_password.startswith("$argon2")
    assert await _upgrading_login(stack, user, PASSWORD)


async def test_upgrading_the_old_hash_never_undoes_a_reset(stack: RealAuthStack) -> None:
    user = await _user_with_an_old_hash(stack)
    verify = _UPGRADING_HELPER.verify_and_update
    checked: list[tuple[bool, str | None]] = []

    def verify_once(password: str, hashed: str) -> tuple[bool, str | None]:
        checked.append(verify(password, hashed))
        return checked[-1]

    with (
        patch.object(_UPGRADING_HELPER, "verify_and_update", verify_once),
        _just_before("record_password_attempt", lambda: _reset_password(stack, user.id)),
    ):
        assert not await _upgrading_login(stack, user, PASSWORD)

    assert checked[0][1] is not None, "the check offered no upgraded hash, so this proves nothing"
    assert await _upgrading_login(stack, user, NEW_PASSWORD)
    assert not await _upgrading_login(stack, user, PASSWORD)
