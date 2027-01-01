"""What a password reset does to the lockout and to two-step sign-in.

A reset proves control of the mailbox, which is all a password was ever backed by. So it
lifts the failed-sign-in lockout for an account without 2FA. It doesn't prove the second
factor: an account with 2FA keeps it on, and stays locked until the lockout expires.
"""
from collections.abc import AsyncIterator
from datetime import datetime, timedelta, timezone
from typing import Any

import pytest
import pytest_asyncio

from platform_shared.repositories import user_repo
from tests.real_auth_stack import PASSWORD, RealAuthStack, StackUser, current_code, make_stack, token_for

NEW_PASSWORD = "a-brand-new-password"
FAILURES = 6


@pytest_asyncio.fixture
async def stack() -> AsyncIterator[RealAuthStack]:
    async with make_stack(pool_size=3, check_tokens=True) as made:
        yield made


async def _account(stack: RealAuthStack, *, with_2fa: bool, locked: bool) -> tuple[StackUser, str, list[str]]:
    """An account with failed sign-ins behind it, locked by them or not yet."""
    secret, recovery_codes = "", []
    if with_2fa:
        user, secret, recovery_codes = await stack.add_user_with_2fa()
    else:
        user = await stack.add_user()
    now = datetime.now(timezone.utc)
    await stack.set_lockout(
        user.id,
        failed_login_count=FAILURES if locked else 3,
        last_failed_login_at=now,
        locked_until=now + timedelta(hours=1) if locked else None,
        # Turning 2FA on ended earlier sessions; this puts that in the past.
        auth_valid_after=now - timedelta(hours=1),
    )
    return await stack.stored_user(user.id), secret, recovery_codes


async def _reset(stack: RealAuthStack, user_id: Any, password: str = NEW_PASSWORD, token: str | None = None) -> Any:
    return await stack.client.post(
        "/auth/reset-password",
        json={"token": token or await stack.reset_token_for(user_id), "password": password},
    )


async def _sign_in(stack: RealAuthStack, email: str, password: str = NEW_PASSWORD, **extra: str) -> Any:
    return await stack.client.post("/auth/totp/login", json={"email": email, "password": password, **extra})


def _lockout(user: StackUser) -> tuple[int, datetime | None, datetime | None]:
    return user.failed_login_count, user.last_failed_login_at, user.locked_until


@pytest.mark.parametrize("locked", [True, False], ids=["locked", "not locked"])
@pytest.mark.asyncio
async def test_without_2fa_a_reset_lifts_the_lockout(stack: RealAuthStack, locked: bool) -> None:
    user, _, _ = await _account(stack, with_2fa=False, locked=locked)

    assert (await _reset(stack, user.id)).status_code == 200

    assert _lockout(await stack.stored_user(user.id)) == (0, None, None)
    signed_in = await _sign_in(stack, user.email)
    assert signed_in.status_code == 200, signed_in.text
    assert signed_in.json()["access_token"]
    await stack.assert_row_is_free(user.id)


@pytest.mark.asyncio
async def test_with_2fa_a_locked_account_stays_locked_until_the_lockout_expires(stack: RealAuthStack) -> None:
    user, secret, recovery_codes = await _account(stack, with_2fa=True, locked=True)

    assert (await _reset(stack, user.id)).status_code == 200

    stored = await stack.stored_user(user.id)
    assert _lockout(stored) == _lockout(user)
    for code in (current_code(secret), recovery_codes[0]):
        refused = await _sign_in(stack, user.email, totp_code=code)
        assert refused.status_code == 400
        assert refused.json()["detail"] == "LOGIN_BAD_CREDENTIALS"

    await stack.set_lockout(user.id, locked_until=datetime.now(timezone.utc) - timedelta(seconds=1))
    assert (await _sign_in(stack, user.email, totp_code=recovery_codes[0])).status_code == 200
    await stack.assert_row_is_free(user.id)


@pytest.mark.asyncio
async def test_2fa_turned_on_while_a_reset_is_under_way_keeps_the_lockout(
    stack: RealAuthStack, monkeypatch: pytest.MonkeyPatch,
) -> None:
    user, _, _ = await _account(stack, with_2fa=False, locked=True)
    token = await stack.reset_token_for(user.id)
    lock_by_id = user_repo.lock_by_id

    async def turn_2fa_on_then_lock(db: Any, user_id: Any, **kwargs: Any) -> Any:
        """The reset has read the account by now; another request changes it."""
        await stack.set_lockout(user_id, totp_enabled=True)
        return await lock_by_id(db, user_id, **kwargs)

    monkeypatch.setattr(user_repo, "lock_by_id", turn_2fa_on_then_lock)

    assert (await _reset(stack, user.id, token=token)).status_code == 200

    assert _lockout(await stack.stored_user(user.id)) == _lockout(user)


@pytest.mark.asyncio
async def test_with_2fa_a_reset_keeps_the_failures_counted(stack: RealAuthStack) -> None:
    user, _, _ = await _account(stack, with_2fa=True, locked=False)

    assert (await _reset(stack, user.id)).status_code == 200

    assert _lockout(await stack.stored_user(user.id)) == _lockout(user)


@pytest.mark.parametrize("locked", [True, False], ids=["locked", "not locked"])
@pytest.mark.asyncio
async def test_a_reset_leaves_2fa_on(stack: RealAuthStack, locked: bool) -> None:
    user, _, recovery_codes = await _account(stack, with_2fa=True, locked=locked)

    assert (await _reset(stack, user.id)).status_code == 200

    stored = await stack.stored_user(user.id)
    assert stored.totp_enabled
    assert (stored.totp_secret, stored.totp_recovery_codes) == (user.totp_secret, user.totp_recovery_codes)
    if locked:
        return
    asked = await _sign_in(stack, user.email)
    assert asked.json() == {"detail": "totp_required"}
    assert (await _sign_in(stack, user.email, totp_code=recovery_codes[0])).status_code == 200


@pytest.mark.parametrize("locked", [True, False], ids=["locked", "not locked"])
@pytest.mark.parametrize("with_2fa", [True, False], ids=["2FA on", "2FA off"])
@pytest.mark.asyncio
async def test_a_reset_ends_the_sessions_of_the_old_password(
    stack: RealAuthStack, with_2fa: bool, locked: bool,
) -> None:
    user, _, _ = await _account(stack, with_2fa=with_2fa, locked=locked)
    phone = await stack.refresh_sessions.issue(user, device_name="Phone", request=None)
    assert phone is not None
    web = {"Authorization": f"Bearer {token_for(user.id, issued_seconds_ago=5)}"}
    assert (await stack.client.get("/auth/totp/status", headers=web)).status_code == 200

    assert (await _reset(stack, user.id)).status_code == 200

    assert (await stack.client.get("/auth/totp/status", headers=web)).status_code == 401
    refreshed = await stack.client.post("/auth/mobile/refresh", json={"refresh_token": phone.refresh_token})
    assert refreshed.status_code == 401
    old = await _sign_in(stack, user.email, password=PASSWORD)
    assert old.status_code == 400


@pytest.mark.parametrize("password, token", [("short", None), (NEW_PASSWORD, "not-a-token")], ids=["password", "token"])
@pytest.mark.asyncio
async def test_a_refused_reset_leaves_the_account_locked(
    stack: RealAuthStack, password: str, token: str | None,
) -> None:
    user, _, _ = await _account(stack, with_2fa=False, locked=True)

    assert (await _reset(stack, user.id, password=password, token=token)).status_code == 400

    assert _lockout(await stack.stored_user(user.id)) == _lockout(user)


@pytest.mark.asyncio
async def test_a_password_change_that_is_not_a_reset_leaves_the_lockout(stack: RealAuthStack) -> None:
    """Changing the password while signed in proves nothing a reset email does."""
    user, _, _ = await _account(stack, with_2fa=False, locked=True)

    await stack.change_password(user.id, NEW_PASSWORD)

    assert _lockout(await stack.stored_user(user.id)) == _lockout(user)
