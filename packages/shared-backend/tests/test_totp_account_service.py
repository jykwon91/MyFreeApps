"""The two-factor account operations every app shares."""
from __future__ import annotations

import hashlib
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pyotp
import pytest

from platform_shared.services import totp_account_service
from platform_shared.services.totp_account_service import TotpAccountService
from platform_shared.services.totp_already_enabled_error import TotpAlreadyEnabledError
from platform_shared.services.totp_service import (
    decrypt_for_user,
    encrypt_for_user,
    generate_secret,
)

_MASTER_KEY = "test-master-key"


def _encrypt(value: str, user_id: uuid.UUID) -> str:
    return encrypt_for_user(value, _MASTER_KEY, user_id)


def _decrypt(value: str, user_id: uuid.UUID) -> str:
    return decrypt_for_user(value, _MASTER_KEY, user_id)


@asynccontextmanager
async def _unit_of_work() -> AsyncIterator[Any]:
    yield MagicMock()


class _SessionModel:
    pass


def _service(*, encrypted: bool = False, session_model: type[Any] | None = _SessionModel) -> TotpAccountService:
    codec = {"encrypt": _encrypt, "decrypt": _decrypt} if encrypted else {}
    return TotpAccountService(
        user_model=object,
        issuer="MyApp",
        unit_of_work_factory=_unit_of_work,
        session_model=session_model,
        **codec,
    )


def _user(
    *,
    secret: str | None = None,
    enabled: bool = True,
    recovery: str | None = None,
    algorithm: str = "sha256",
    locked_until: datetime | None = None,
) -> SimpleNamespace:
    return SimpleNamespace(
        id=uuid.uuid4(),
        email="a@example.com",
        totp_secret=secret,
        totp_enabled=enabled,
        totp_recovery_codes=recovery,
        totp_algorithm=algorithm,
        totp_last_used_step=None,
        locked_until=locked_until,
        auth_valid_after=None,
    )


def _as_signed_in(user: SimpleNamespace) -> SimpleNamespace:
    """The caller as their token was checked, before the service reads the row again."""
    return SimpleNamespace(auth_valid_after=user.auth_valid_after)


def _code(secret: str, algorithm: str = "sha256") -> str:
    return pyotp.TOTP(secret, digest=getattr(hashlib, algorithm)).now()


@pytest.fixture
def restarted(monkeypatch: pytest.MonkeyPatch) -> AsyncMock:
    restart = AsyncMock()
    monkeypatch.setattr(totp_account_service.refresh_session_repo, "restart_owned", restart)
    return restart


@pytest.fixture
def stored(monkeypatch: pytest.MonkeyPatch) -> Any:
    def _store(user: SimpleNamespace | None) -> None:
        monkeypatch.setattr(totp_account_service, "lock_by_id", AsyncMock(return_value=user))
        monkeypatch.setattr(totp_account_service, "lock_by_email", AsyncMock(return_value=user))

    return _store


@pytest.mark.asyncio
async def test_setup_stores_a_new_secret_and_leaves_2fa_off(stored: Any) -> None:
    user = _user(secret="OLD", enabled=False, recovery="STALE", algorithm="sha1")
    user.totp_last_used_step = 99
    stored(user)

    secret, uri = await _service().setup_totp(user.id)

    assert user.totp_secret == secret
    assert user.totp_recovery_codes is None
    assert user.totp_algorithm == "sha256"
    assert user.totp_last_used_step is None
    assert user.totp_enabled is False
    assert uri.startswith("otpauth://totp/")
    assert "issuer=MyApp" in uri


@pytest.mark.asyncio
async def test_setup_for_an_unknown_user_raises(stored: Any) -> None:
    stored(None)

    with pytest.raises(ValueError):
        await _service().setup_totp(uuid.uuid4())


@pytest.mark.asyncio
async def test_confirm_with_the_right_code_turns_2fa_on(stored: Any) -> None:
    secret = generate_secret()
    user = _user(secret=secret, enabled=False)
    stored(user)

    verified, recovery = await _service().confirm_totp(user.id, _code(secret), checked_user=_as_signed_in(user))

    assert verified
    assert len(recovery) == 8
    assert user.totp_enabled is True
    assert user.totp_recovery_codes == ",".join(recovery)


@pytest.mark.asyncio
async def test_confirm_keeps_the_algorithm_the_secret_was_enrolled_with(stored: Any) -> None:
    """Rewriting it here would break every later code for a SHA-1 enrollment."""
    secret = generate_secret()
    user = _user(secret=secret, enabled=False, algorithm="sha1")
    stored(user)

    verified, _ = await _service().confirm_totp(user.id, _code(secret, "sha1"), checked_user=_as_signed_in(user))

    assert verified
    assert user.totp_algorithm == "sha1"


@pytest.mark.asyncio
async def test_confirm_with_a_wrong_code_changes_nothing(stored: Any) -> None:
    user = _user(secret=generate_secret(), enabled=False)
    stored(user)

    assert await _service().confirm_totp(user.id, "000000", checked_user=_as_signed_in(user)) == (None, [])
    assert user.totp_enabled is False
    assert user.totp_recovery_codes is None


@pytest.mark.asyncio
async def test_disable_with_the_right_code_clears_everything(stored: Any) -> None:
    secret = generate_secret()
    user = _user(secret=secret, recovery="AAAA1111")
    stored(user)

    assert await _service().disable_totp(user.id, _code(secret), checked_user=_as_signed_in(user))

    assert user.totp_enabled is False
    assert user.totp_secret is None
    assert user.totp_recovery_codes is None
    assert user.totp_algorithm == "sha1"
    assert user.totp_last_used_step is None


@pytest.mark.asyncio
async def test_disable_with_a_wrong_code_changes_nothing(stored: Any) -> None:
    secret = generate_secret()
    user = _user(secret=secret)
    stored(user)

    assert await _service().disable_totp(user.id, "000000", checked_user=_as_signed_in(user)) is None
    assert user.totp_enabled is True
    assert user.totp_secret == secret


@pytest.mark.asyncio
async def test_login_accepts_the_right_code(stored: Any) -> None:
    secret = generate_secret()
    stored(_user(secret=secret))

    assert await _service().validate_totp_for_login("a@example.com", _code(secret)) == (True, False)


@pytest.mark.asyncio
async def test_login_removes_the_recovery_code_it_accepts(stored: Any) -> None:
    user = _user(secret=generate_secret(), recovery="AAAA1111,BBBB2222")
    stored(user)

    assert await _service().validate_totp_for_login(user.email, "AAAA1111") == (True, True)
    assert user.totp_recovery_codes == "BBBB2222"


@pytest.mark.asyncio
async def test_login_clears_the_column_when_the_last_recovery_code_goes(stored: Any) -> None:
    user = _user(secret=generate_secret(), recovery="AAAA1111")
    stored(user)

    await _service().validate_totp_for_login(user.email, "AAAA1111")

    assert user.totp_recovery_codes is None


@pytest.mark.asyncio
@pytest.mark.parametrize("user", [None, _user(secret="X", enabled=False), _user(secret=None)])
async def test_login_rejects_without_enrolled_2fa(stored: Any, user: SimpleNamespace | None) -> None:
    stored(user)

    assert await _service().validate_totp_for_login("a@example.com", "123456") == (False, False)


@pytest.mark.asyncio
async def test_login_refuses_a_code_it_has_already_accepted(stored: Any) -> None:
    secret = generate_secret()
    user = _user(secret=secret)
    stored(user)
    code = _code(secret)
    service = _service()

    assert await service.validate_totp_for_login(user.email, code) == (True, False)
    assert await service.validate_totp_for_login(user.email, code) == (False, False)


@pytest.mark.asyncio
async def test_a_code_spent_at_login_cant_pass_the_step_up_check(stored: Any) -> None:
    secret = generate_secret()
    user = _user(secret=secret)
    stored(user)
    code = _code(secret)
    service = _service()

    await service.validate_totp_for_login(user.email, code)

    assert await service.verify_totp_code(AsyncMock(), user.id, code) is False


@pytest.mark.asyncio
async def test_a_code_spent_confirming_cant_disable_2fa(stored: Any) -> None:
    secret = generate_secret()
    user = _user(secret=secret, enabled=False)
    stored(user)
    code = _code(secret)
    service = _service()

    await service.confirm_totp(user.id, code, checked_user=_as_signed_in(user))

    assert await service.disable_totp(user.id, code, checked_user=_as_signed_in(user)) is None
    assert user.totp_enabled is True


@pytest.mark.asyncio
async def test_setup_when_already_on_keeps_the_secret_and_recovery_codes(stored: Any) -> None:
    secret = generate_secret()
    user = _user(secret=secret, enabled=True, recovery="AAAA1111")
    stored(user)

    with pytest.raises(TotpAlreadyEnabledError):
        await _service().setup_totp(user.id)

    assert (user.totp_secret, user.totp_recovery_codes) == (secret, "AAAA1111")


@pytest.mark.asyncio
async def test_confirm_when_already_on_keeps_the_recovery_codes(stored: Any) -> None:
    secret = generate_secret()
    user = _user(secret=secret, enabled=True, recovery="AAAA1111")
    stored(user)

    assert await _service().confirm_totp(user.id, _code(secret), checked_user=_as_signed_in(user)) == (None, [])
    assert user.totp_recovery_codes == "AAAA1111"


@pytest.mark.asyncio
async def test_a_right_code_cant_disable_a_locked_account_or_get_spent(stored: Any) -> None:
    secret = generate_secret()
    locked = datetime.now(tz=timezone.utc) + timedelta(minutes=5)
    user = _user(secret=secret, locked_until=locked)
    stored(user)

    assert await _service().disable_totp(user.id, _code(secret), checked_user=_as_signed_in(user)) is None
    assert user.totp_enabled is True
    assert user.totp_last_used_step is None


@pytest.mark.asyncio
async def test_step_up_spends_a_code(stored: Any) -> None:
    secret = generate_secret()
    user = _user(secret=secret)
    stored(user)
    code = _code(secret)
    db = AsyncMock()
    service = _service()

    assert await service.verify_totp_code(db, user.id, code) is True
    assert user.totp_last_used_step is not None
    assert await service.verify_totp_code(db, user.id, code) is False


@pytest.mark.asyncio
async def test_step_up_spends_a_recovery_code(stored: Any) -> None:
    user = _user(secret=generate_secret(), recovery="AAAA1111,BBBB2222")
    stored(user)
    db = AsyncMock()
    service = _service()

    assert await service.verify_totp_code(db, user.id, "AAAA1111") is True
    assert user.totp_recovery_codes == "BBBB2222"
    assert await service.verify_totp_code(db, user.id, "AAAA1111") is False


@pytest.mark.asyncio
async def test_step_up_rejects_a_wrong_code(stored: Any) -> None:
    user = _user(secret=generate_secret())
    stored(user)
    db = AsyncMock()

    assert await _service().verify_totp_code(db, user.id, "000000") is False
    assert await _service().verify_totp_code(db, user.id, "") is False


@pytest.mark.asyncio
@pytest.mark.parametrize("user", [None, _user(secret="X", enabled=False), _user(secret=None)])
async def test_step_up_rejects_without_enrolled_2fa(stored: Any, user: SimpleNamespace | None) -> None:
    stored(user)

    assert await _service().verify_totp_code(AsyncMock(), uuid.uuid4(), "123456") is False


@pytest.mark.asyncio
async def test_encrypted_values_are_written_and_read_through_the_codec(stored: Any) -> None:
    """MyBookkeeper's stored secrets must stay readable after the move."""
    user = _user(secret=None, enabled=False)
    stored(user)
    service = _service(encrypted=True)

    secret, _ = await service.setup_totp(user.id)
    assert user.totp_secret != secret
    assert _decrypt(user.totp_secret, user.id) == secret

    verified, recovery = await service.confirm_totp(user.id, _code(secret), checked_user=_as_signed_in(user))
    assert verified
    assert _decrypt(user.totp_recovery_codes, user.id) == ",".join(recovery)

    assert await service.validate_totp_for_login(user.email, recovery[0]) == (True, True)
    assert _decrypt(user.totp_recovery_codes, user.id) == ",".join(recovery[1:])
    user.totp_last_used_step = None
    assert await service.validate_totp_for_login(user.email, _code(secret)) == (True, False)


def _two_factor_change(turn_on: bool) -> tuple[SimpleNamespace, Any]:
    secret = generate_secret()
    user = _user(secret=secret, enabled=not turn_on)
    return user, (lambda service, **kwargs: (
        service.confirm_totp(user.id, _code(secret), checked_user=_as_signed_in(user), **kwargs)
        if turn_on
        else service.disable_totp(user.id, _code(secret), checked_user=_as_signed_in(user), **kwargs)
    ))


@pytest.mark.parametrize("turn_on", [True, False], ids=["turn on", "turn off"])
@pytest.mark.asyncio
async def test_a_two_factor_change_ends_every_earlier_session(
    stored: Any, restarted: AsyncMock, turn_on: bool,
) -> None:
    """Someone turning 2FA on may be shutting out an intruder who is signed in."""
    user, change = _two_factor_change(turn_on)
    stored(user)
    before = datetime.now(timezone.utc)

    assert await change(_service())

    assert before <= user.auth_valid_after <= datetime.now(timezone.utc)
    restarted.assert_not_awaited()


@pytest.mark.parametrize("turn_on", [True, False], ids=["turn on", "turn off"])
@pytest.mark.asyncio
async def test_the_callers_phone_session_restarts_at_the_cutoff(
    stored: Any, restarted: AsyncMock, turn_on: bool,
) -> None:
    user, change = _two_factor_change(turn_on)
    stored(user)
    phone_session = uuid.uuid4()

    assert await change(_service(), keep_session_id=phone_session)

    restarted.assert_awaited_once()
    args, kwargs = restarted.await_args.args, restarted.await_args.kwargs
    assert args[1:] == (_SessionModel, user.id, phone_session)
    assert kwargs == {"at": user.auth_valid_after}


@pytest.mark.parametrize("turn_on", [True, False], ids=["turn on", "turn off"])
@pytest.mark.asyncio
async def test_the_change_hands_back_the_cutoff_it_set(
    stored: Any, restarted: AsyncMock, turn_on: bool,
) -> None:
    """The caller's new token is issued as of it, so a later change still ends that token."""
    user, change = _two_factor_change(turn_on)
    stored(user)

    result = await change(_service())

    assert (result[0] if turn_on else result) == user.auth_valid_after


@pytest.mark.parametrize("turn_on", [True, False], ids=["turn on", "turn off"])
@pytest.mark.asyncio
async def test_keeping_a_phone_signed_in_needs_the_session_model(
    stored: Any, restarted: AsyncMock, turn_on: bool,
) -> None:
    """An error rolls the change back. Carrying on would sign the phone out."""
    user, change = _two_factor_change(turn_on)
    stored(user)

    with pytest.raises(RuntimeError):
        await change(_service(session_model=None), keep_session_id=uuid.uuid4())


@pytest.mark.asyncio
async def test_a_wrong_code_ends_no_session(stored: Any, restarted: AsyncMock) -> None:
    user = _user(secret=generate_secret())
    stored(user)

    assert await _service().disable_totp(
        user.id, "000000", checked_user=_as_signed_in(user), keep_session_id=uuid.uuid4(),
    ) is None
    assert user.auth_valid_after is None
    restarted.assert_not_awaited()
