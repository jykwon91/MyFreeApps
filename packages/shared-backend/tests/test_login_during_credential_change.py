"""A sign-in still being checked when the password or 2FA changes gets no session.

The change ends every session by moving the cutoff. A sign-in that passed against the
old password would otherwise be stamped after it, and outlive the change.

A web token's times are whole seconds, so one accepted in the same second as the change
survives it. The web tests here move the acceptance back to an earlier second.
"""
import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import AbstractContextManager
from datetime import datetime, timedelta, timezone
from typing import Any
from unittest.mock import patch

import pytest
import pytest_asyncio
from fastapi_users.db import SQLAlchemyUserDatabase
from fastapi_users.password import PasswordHelper
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
from pwdlib.hashers.bcrypt import BcryptHasher

from platform_shared.auth.jwt_backend import IatJWTStrategy
from platform_shared.auth.user_manager import PlatformBaseUserManager
from platform_shared.core.auth_events import AuthEventType
from platform_shared.services.account_guard_service import AccountGuardService
from platform_shared.services.refresh_session_service import RefreshSessionService
from platform_shared.services.totp_account_service import TotpAccountService
from tests.real_auth_stack import (
    PASSWORD,
    SECRET,
    RealAuthStack,
    StackUser,
    current_code,
    make_stack,
    token_for,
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


def _just_before(
    step: str, change: Callable[[], Awaitable[object]], *, of: type[Any] = AccountGuardService,
) -> AbstractContextManager[Any]:
    """Run ``change`` once, just before ``step``. The guard's steps save what a password or
    code check found."""
    original = getattr(of, step)
    ran: list[bool] = []

    async def changed_first(self: Any, *args: Any, **kwargs: Any) -> Any:
        if not ran:
            ran.append(True)
            await change()
        return await original(self, *args, **kwargs)

    return patch.object(of, step, changed_first)


def _a_few_seconds_ago() -> datetime:
    return datetime.now(timezone.utc) - timedelta(seconds=3)


async def _token_works(stack: RealAuthStack, token: str) -> bool:
    response = await stack.client.get("/auth/totp/status", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code in (200, 401)
    return response.status_code == 200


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
        "record_password_attempt", lambda: stack.totp.confirm_totp(user.id, current_code(secret), checked_user=user),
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

    with _just_before("issue", lambda: _reset_password(stack, user.id), of=RefreshSessionService):
        resp = await stack.client.post("/auth/mobile/login", json={"email": user.email, "password": PASSWORD})

    assert (resp.status_code, resp.json()["detail"]) == (400, "LOGIN_BAD_CREDENTIALS")
    assert await stack.stored_refresh_sessions(user.id) == []
    assert await _login_failures(stack, user) == ["credentials_changed"]
    assert await stack.stored_event_types(user.id) == [AuthEventType.LOGIN_FAILURE], "It never succeeded."


async def test_a_login_arriving_while_the_reset_is_being_saved_is_refused(stack: RealAuthStack) -> None:
    """The reset holds the row from before it picks its cutoff until it is saved."""
    user = await stack.add_user()
    logins: list[asyncio.Task[Any]] = []

    async def log_in_meanwhile() -> None:
        body = {"email": user.email, "password": PASSWORD}
        logins.append(asyncio.create_task(stack.client.post("/auth/mobile/login", json=body)))
        await asyncio.wait(logins, timeout=0.5)

    with _just_before("update", log_in_meanwhile, of=SQLAlchemyUserDatabase):
        await _reset_password(stack, user.id)

    assert (await logins[0]).status_code == 400
    assert await stack.stored_refresh_sessions(user.id) == []


@pytest.mark.parametrize(
    ("path", "has_2fa"),
    [("/auth/jwt/login", False), ("/auth/totp/login", False), ("/auth/totp/login", True)],
    ids=["jwt", "password only", "with 2fa"],
)
async def test_a_web_token_written_after_the_reset_ends_with_it(
    stack: RealAuthStack, path: str, has_2fa: bool,
) -> None:
    """The login was accepted, then the reset landed, then the token was written."""
    user = await stack.add_user()
    body = {"email": user.email, "password": PASSWORD}
    if has_2fa:
        user, secret, _ = await stack.add_user_with_2fa()
        body = {"email": user.email, "password": PASSWORD, "totp_code": current_code(secret)}
    form = {"data": {"username": user.email, "password": PASSWORD}} if path == "/auth/jwt/login" else {"json": body}

    with (
        patch("platform_shared.services.account_guard_service._now", _a_few_seconds_ago),
        _just_before("write_token", lambda: _reset_password(stack, user.id), of=IatJWTStrategy),
    ):
        resp = await stack.client.post(path, **form)

    assert resp.status_code == 200
    assert not await _token_works(stack, resp.json()["access_token"])


async def _phone_caller(stack: RealAuthStack, user: StackUser, **extra: str) -> dict[str, Any]:
    resp = await stack.client.post(
        "/auth/mobile/login", json={"email": user.email, "password": PASSWORD, **extra},
    )
    assert resp.status_code == 200
    return resp.json()


@pytest.mark.parametrize("turn_on", [True, False], ids=["turn on", "turn off"])
async def test_a_2fa_change_doesnt_undo_a_reset_that_landed_during_it(stack: RealAuthStack, turn_on: bool) -> None:
    """Whoever sent it is signed out by the reset, and must not be signed back in."""
    if turn_on:
        user = await stack.add_user()
        phone = await _phone_caller(stack, user)
        secret, _ = await stack.totp.setup_totp(user.id)
    else:
        user, secret, _ = await stack.add_user_with_2fa()
        phone = await _phone_caller(stack, user, totp_code=current_code(secret))
        await stack.make_code_usable_again(user.id)
    path, step = ("/auth/totp/verify", "confirm_totp") if turn_on else ("/auth/totp/disable", "disable_totp")

    with _just_before(step, lambda: _reset_password(stack, user.id), of=TotpAccountService):
        resp = await stack.client.post(
            path,
            json={"code": current_code(secret)},
            headers={"Authorization": f"Bearer {phone['access_token']}"},
        )

    assert resp.status_code == 401
    stored = await stack.stored_user(user.id)
    assert stored.totp_enabled is not turn_on
    assert stored.failed_login_count == 0, "The code was right: not a guess."
    refreshed = await stack.client.post("/auth/mobile/refresh", json={"refresh_token": phone["refresh_token"]})
    assert refreshed.status_code == 401
    assert not await _token_works(stack, phone["access_token"])


@pytest.mark.parametrize("turn_on", [True, False], ids=["turn on", "turn off"])
async def test_a_reset_just_after_a_2fa_change_ends_the_new_token_too(stack: RealAuthStack, turn_on: bool) -> None:
    if turn_on:
        user = await stack.add_user()
        secret, _ = await stack.totp.setup_totp(user.id)
    else:
        user, secret, _ = await stack.add_user_with_2fa()
    path = "/auth/totp/verify" if turn_on else "/auth/totp/disable"

    with (
        patch("platform_shared.services.totp_account_service.session_cutoff_now", _a_few_seconds_ago),
        _just_before("reissue", lambda: _reset_password(stack, user.id), of=IatJWTStrategy),
    ):
        resp = await stack.client.post(
            path,
            json={"code": current_code(secret)},
            headers={"Authorization": f"Bearer {token_for(user.id)}"},
        )

    assert resp.status_code == 200
    assert not await _token_works(stack, resp.json()["access_token"])


async def test_a_double_press_is_still_told_2fa_is_already_on(stack: RealAuthStack) -> None:
    """The first press moved the cutoff. Its twin mustn't sign the caller out."""
    user = await stack.add_user()
    secret, _ = await stack.totp.setup_totp(user.id)
    code = current_code(secret)

    async def first_press() -> None:
        assert (await stack.totp.confirm_totp(user.id, code, checked_user=user))[0]

    with _just_before("begin_attempt", first_press):
        resp = await stack.client.post(
            "/auth/totp/verify", json={"code": code}, headers={"Authorization": f"Bearer {token_for(user.id)}"},
        )

    assert (resp.status_code, resp.json()["detail"]) == (400, "2FA is already enabled")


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
