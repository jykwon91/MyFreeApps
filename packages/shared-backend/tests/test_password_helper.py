"""A login with text the hasher or the database can't take is a wrong login, not a server error."""
import subprocess
import sys
from collections.abc import AsyncIterator
from typing import Any

import bcrypt
import pytest
import pytest_asyncio
from fastapi_users.password import PasswordHelper

from platform_shared.auth.password_helper import PlatformPasswordHelper
from platform_shared.auth.user_manager import PlatformBaseUserManager
from platform_shared.core.auth_events import AuthEventType
from tests.real_auth_stack import SECRET, RealAuthStack, StackUser, make_stack

RIGHT = "the-right-password"
HALF_A_PAIR = "the-right-\ud800password"
OVER_72_BYTES = "é" * 40
BCRYPT_HASH = bcrypt.hashpw(RIGHT.encode(), bcrypt.gensalt(rounds=4)).decode()


class _RealHasherManager(PlatformBaseUserManager):
    reset_password_token_secret = SECRET
    verification_token_secret = SECRET
    hibp_enabled = False

    def __init__(self, user_db: Any) -> None:
        super().__init__(user_db)
        # Set after, because the test hasher, once installed, replaces it in the parent's.
        self.password_helper = PlatformPasswordHelper()


@pytest_asyncio.fixture
async def stack(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[RealAuthStack]:
    monkeypatch.setattr("tests.real_auth_stack._Manager", _RealHasherManager)
    async with make_stack(pool_size=1) as made:
        yield made


async def _user(stack: RealAuthStack, hashed_password: str) -> StackUser:
    user = await stack.add_user()
    await stack.set_lockout(user.id, hashed_password=hashed_password)
    return user


@pytest.mark.parametrize("password", [HALF_A_PAIR, OVER_72_BYTES], ids=["half a pair", "over 72 bytes"])
@pytest.mark.parametrize("stored", ["argon2", "bcrypt"])
async def test_the_form_login_counts_it_as_wrong(stack: RealAuthStack, password: str, stored: str) -> None:
    """A form can bring half a pair (a multipart one in UTF-7). JSON is cleaned on its way in."""
    user = await _user(stack, BCRYPT_HASH if stored == "bcrypt" else PasswordHelper().hash(RIGHT))

    assert await stack.jwt_login(user.email, password) is None

    stored_user = await stack.stored_user(user.id)
    assert stored_user is not None and stored_user.failed_login_count == 1


@pytest.mark.parametrize("path", ["/auth/totp/login", "/auth/mobile/login"])
async def test_a_long_password_gets_the_answer_an_unknown_email_gets(stack: RealAuthStack, path: str) -> None:
    user = await _user(stack, BCRYPT_HASH)

    known, unknown = [
        await stack.client.post(path, json={"email": email, "password": OVER_72_BYTES})
        for email in (user.email, "nobody@example.com")
    ]

    assert (known.status_code, known.json()) == (unknown.status_code, unknown.json())
    assert (known.status_code, known.json()["detail"]) == (400, "LOGIN_BAD_CREDENTIALS")


async def test_asking_for_a_long_password_again_counts_it_as_wrong(stack: RealAuthStack) -> None:
    user = await _user(stack, BCRYPT_HASH)
    stack.signed_in = user.id

    resp = await stack.client.request(
        "DELETE", "/users/me", json={"password": OVER_72_BYTES, "confirm_email": user.email},
    )

    assert resp.status_code == 403
    assert await stack.stored_user(user.id) is not None


@pytest.mark.parametrize("path", ["/auth/totp/login", "/auth/mobile/login"])
@pytest.mark.parametrize("email", ["a\0b@example.com", "ab@exam\0ple.com"], ids=["before the @", "after it"])
async def test_an_email_the_database_refuses_is_nobodys(stack: RealAuthStack, path: str, email: str) -> None:
    resp = await stack.client.post(path, json={"email": email, "password": RIGHT})

    assert (resp.status_code, resp.json()["detail"]) == (400, "LOGIN_BAD_CREDENTIALS")
    assert await stack.stored_event_types(None) == [AuthEventType.LOGIN_FAILURE]


@pytest.mark.parametrize("password", [RIGHT, "ünïcode-påssword", "emoji-😀-password", "é" * 36])
def test_every_other_password_works_as_before(password: str) -> None:
    helper = PlatformPasswordHelper()
    in_bcrypt = bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=4)).decode()

    for theirs in (PasswordHelper().hash(password), in_bcrypt):
        assert helper.verify_and_update(password, theirs)[0]
        assert not helper.verify_and_update(f"{password[:-1]}?", theirs)[0]
    assert helper.verify_and_update(password, in_bcrypt)[1] is not None, "bcrypt is still upgraded"
    assert PasswordHelper().verify_and_update(password, helper.hash(password))[0]


def test_every_user_manager_gets_it() -> None:
    """In a fresh interpreter: the test hasher replaces it for the rest of this one."""
    check = (
        "from platform_shared.auth.user_manager import PlatformBaseUserManager as Manager\n"
        "from platform_shared.auth.password_helper import PlatformPasswordHelper\n"
        "assert type(Manager(None).password_helper) is PlatformPasswordHelper\n"
    )
    done = subprocess.run([sys.executable, "-c", check], capture_output=True, text=True, timeout=60)
    assert done.returncode == 0, done.stderr
