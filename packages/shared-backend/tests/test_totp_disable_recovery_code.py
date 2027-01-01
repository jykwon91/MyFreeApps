"""A recovery code turns two-step sign-in off, so losing the authenticator isn't permanent."""
from collections.abc import AsyncIterator
from datetime import datetime, timedelta, timezone
from typing import Any

import pytest
import pytest_asyncio

from platform_shared.core.auth_events import AuthEventType
from tests.real_auth_stack import PASSWORD, RealAuthStack, current_code, make_stack

NEW_PASSWORD = "a-brand-new-password"


@pytest_asyncio.fixture
async def stack() -> AsyncIterator[RealAuthStack]:
    async with make_stack(pool_size=3, check_tokens=True) as made:
        yield made


async def _sign_in(stack: RealAuthStack, email: str, code: str, password: str = PASSWORD) -> dict[str, str]:
    response = await stack.client.post(
        "/auth/totp/login", json={"email": email, "password": password, "totp_code": code},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


async def _disable(stack: RealAuthStack, headers: dict[str, str], code: str) -> Any:
    return await stack.client.post("/auth/totp/disable", json={"code": code}, headers=headers)


@pytest.mark.parametrize("typed", [str.upper, str.lower])
@pytest.mark.asyncio
async def test_after_a_reset_a_lost_authenticator_can_be_replaced(stack: RealAuthStack, typed: Any) -> None:
    user, old_secret, codes = await stack.add_user_with_2fa()
    token = await stack.reset_token_for(user.id)
    reset = await stack.client.post("/auth/reset-password", json={"token": token, "password": NEW_PASSWORD})
    assert reset.status_code == 200, reset.text

    headers = await _sign_in(stack, user.email, codes[0], NEW_PASSWORD)
    off = await _disable(stack, headers, typed(codes[1]))

    assert off.status_code == 200, off.text
    stored = await stack.stored_user(user.id)
    assert not stored.totp_enabled
    assert (stored.totp_secret, stored.totp_recovery_codes) == (None, None)
    # The log says a recovery code did it, not the authenticator.
    events = await stack.stored_event_types(user.id)
    assert events[-2:] == [AuthEventType.TOTP_DISABLED, AuthEventType.TOTP_RECOVERY_USED]

    headers = {"Authorization": f"Bearer {off.json()['access_token']}"}
    setup = await stack.client.post("/auth/totp/setup", json={"password": NEW_PASSWORD}, headers=headers)
    assert setup.status_code == 200, setup.text
    secret = setup.json()["secret"]
    assert secret != old_secret
    on = await stack.client.post("/auth/totp/verify", json={"code": current_code(secret)}, headers=headers)
    assert on.status_code == 200, on.text
    assert set(on.json()["recovery_codes"]).isdisjoint(codes)
    assert (await stack.stored_user(user.id)).totp_enabled


@pytest.mark.asyncio
async def test_a_spent_recovery_code_is_a_wrong_guess(stack: RealAuthStack) -> None:
    user, _, codes = await stack.add_user_with_2fa()
    headers = await _sign_in(stack, user.email, codes[0])

    refused = await _disable(stack, headers, codes[0])

    assert refused.status_code == 400
    assert refused.json()["detail"] == "Invalid code"
    stored = await stack.stored_user(user.id)
    assert stored.totp_enabled
    assert stored.failed_login_count == 1


@pytest.mark.asyncio
async def test_a_locked_account_keeps_2fa_and_the_recovery_code(stack: RealAuthStack) -> None:
    user, _, codes = await stack.add_user_with_2fa()
    headers = await _sign_in(stack, user.email, codes[0])
    await stack.set_lockout(user.id, locked_until=datetime.now(timezone.utc) + timedelta(hours=1))
    before = (await stack.stored_user(user.id)).totp_recovery_codes

    refused = await _disable(stack, headers, codes[1])

    assert refused.status_code == 429
    stored = await stack.stored_user(user.id)
    assert stored.totp_enabled
    assert stored.totp_recovery_codes == before


@pytest.mark.parametrize("code", ["1234567", "ABCDEF", "ABCDEFGH", "123456789", ""])
@pytest.mark.asyncio
async def test_only_the_two_kinds_of_code_are_accepted(stack: RealAuthStack, code: str) -> None:
    user, _, codes = await stack.add_user_with_2fa()
    headers = await _sign_in(stack, user.email, codes[0])

    assert (await _disable(stack, headers, code)).status_code == 422


@pytest.mark.asyncio
async def test_the_authenticator_turning_it_off_is_not_logged_as_a_recovery_code(stack: RealAuthStack) -> None:
    user, secret, codes = await stack.add_user_with_2fa()
    headers = await _sign_in(stack, user.email, codes[0])
    await stack.make_code_usable_again(user.id)

    assert (await _disable(stack, headers, current_code(secret))).status_code == 200

    events = await stack.stored_event_types(user.id)
    assert events.count(AuthEventType.TOTP_RECOVERY_USED) == 1  # the sign-in
