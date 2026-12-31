"""Turning two-step sign-in off emails the account owner."""
import logging
import uuid
from collections.abc import AsyncIterator
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any

import pytest
import pytest_asyncio

from platform_shared.core.tracked_task import drain_tracked
from platform_shared.services.account_guard_service import AccountGuardService
from platform_shared.services.email_send_error import EmailSendError
from platform_shared.services.email_service import EmailService
from platform_shared.services.totp_disabled_email import send_totp_disabled_email
from tests.real_auth_stack import (
    BRANDING,
    EMAIL_SETTINGS,
    RealAuthStack,
    current_code,
    make_stack,
)

EMAIL = "owner@example.com"
DISABLED_AT = datetime(2026, 3, 5, 14, 7, 31, tzinfo=timezone.utc)


@pytest_asyncio.fixture
async def stack() -> AsyncIterator[RealAuthStack]:
    async with make_stack(pool_size=3) as made:
        yield made


class _Outbox:
    """Stands in for the mail server. ``on_send`` runs while the email is going out."""

    def __init__(self) -> None:
        self.sent: list[tuple[list[str], str, str]] = []
        self.on_send: Any = None

    async def send(self, to: list[str], subject: str, body_html: str, **_: Any) -> None:
        if self.on_send is not None:
            await self.on_send()
        self.sent.append((to, subject, body_html))


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> _Outbox:
    box = _Outbox()

    async def send(_self: EmailService, to: list[str], subject: str, body_html: str, **kwargs: Any) -> None:
        await box.send(to, subject, body_html, **kwargs)

    monkeypatch.setattr(EmailService, "send_or_raise_async", send)
    return box


async def _disable(stack: RealAuthStack, user_id: uuid.UUID, code: str) -> Any:
    stack.signed_in = user_id
    response = await stack.client.post("/auth/totp/disable", json={"code": code})
    await drain_tracked()
    return response


@pytest.mark.parametrize("code_kind", ["authenticator", "recovery"])
@pytest.mark.asyncio
async def test_the_owner_is_told_after_the_change_is_saved(
    stack: RealAuthStack, outbox: _Outbox, code_kind: str,
) -> None:
    user, secret, recovery_codes = await stack.add_user_with_2fa()
    code = current_code(secret) if code_kind == "authenticator" else recovery_codes[0]
    enabled_while_sending: list[bool] = []

    async def read_stored_user() -> None:
        enabled_while_sending.append((await stack.stored_user(user.id)).totp_enabled)

    outbox.on_send = read_stored_user

    response = await _disable(stack, user.id, code)

    assert response.status_code == 200, response.text
    assert enabled_while_sending == [False]
    [(to, subject, body)] = outbox.sent
    assert to == [user.email]
    assert subject == "Two-step sign-in was turned off on your TestApp account"
    cutoff = (await stack.stored_user(user.id)).auth_valid_after.astimezone(timezone.utc)
    assert f"{cutoff.day} {cutoff:%B %Y} at {cutoff:%H:%M} UTC" in body
    assert 'href="https://app.example.com/forgot-password"' in body
    assert "turn two-step sign-in back on" in body
    assert code not in body and secret not in body


@pytest.mark.asyncio
async def test_a_wrong_code_sends_nothing(stack: RealAuthStack, outbox: _Outbox) -> None:
    user, _, _ = await stack.add_user_with_2fa()

    response = await _disable(stack, user.id, "00000000")

    assert response.status_code == 400, response.text
    assert outbox.sent == []


@pytest.mark.asyncio
async def test_a_locked_account_sends_nothing(stack: RealAuthStack, outbox: _Outbox) -> None:
    user, secret, _ = await stack.add_user_with_2fa()
    await stack.set_lockout(user.id, locked_until=datetime.now(timezone.utc) + timedelta(hours=1))

    response = await _disable(stack, user.id, current_code(secret))

    assert response.status_code == 429, response.text
    assert outbox.sent == []


@pytest.mark.asyncio
async def test_a_mail_failure_keeps_the_change_and_is_logged(
    stack: RealAuthStack, outbox: _Outbox, caplog: pytest.LogCaptureFixture,
) -> None:
    user, secret, _ = await stack.add_user_with_2fa()

    async def refuse() -> None:
        raise EmailSendError(f"refused {user.email}", kind="transient", smtp_code=451)

    outbox.on_send = refuse

    response = await _disable(stack, user.id, current_code(secret))

    assert response.status_code == 200, response.text
    assert response.json()["access_token"]
    assert not (await stack.stored_user(user.id)).totp_enabled
    [record] = [r for r in caplog.records if r.name.endswith("totp_disabled_email")]
    assert record.levelno == logging.ERROR
    assert f"user_id={user.id}" in record.getMessage()
    assert "smtp_code=451" in record.getMessage()
    assert user.email not in caplog.text


@pytest.mark.parametrize(
    "overrides",
    [
        {"environment": "production"},
        {"environment": "production", "email_backend": "smtp"},
        {"email_backend": "smtp"},
    ],
    ids=["console in production", "no smtp settings in production", "no smtp settings in test"],
)
@pytest.mark.asyncio
async def test_email_that_cannot_be_sent_is_an_error(
    overrides: dict[str, str], caplog: pytest.LogCaptureFixture,
) -> None:
    settings = SimpleNamespace(**(vars(EMAIL_SETTINGS) | overrides))
    user_id = uuid.uuid4()

    await send_totp_disabled_email(
        settings=settings, branding=BRANDING, user_id=user_id, email=EMAIL, disabled_at=DISABLED_AT,
    )

    [record] = [r for r in caplog.records if r.name.endswith("totp_disabled_email")]
    assert record.levelno == logging.ERROR
    assert str(user_id) in record.getMessage()
    assert "kind=not_configured" in record.getMessage()
    assert "EMAIL_BACKEND" in record.getMessage() or "SMTP_" in record.getMessage().upper()
    assert EMAIL not in caplog.text


@pytest.mark.asyncio
async def test_the_time_is_shown_in_utc(outbox: _Outbox) -> None:
    await send_totp_disabled_email(
        settings=EMAIL_SETTINGS,
        branding=BRANDING,
        user_id=uuid.uuid4(),
        email=EMAIL,
        disabled_at=DISABLED_AT.astimezone(timezone(timedelta(hours=-6))),
    )

    assert "5 March 2026 at 14:07 UTC" in outbox.sent[0][2]


@pytest.mark.asyncio
async def test_an_unexpected_failure_is_logged_without_its_message(
    outbox: _Outbox, caplog: pytest.LogCaptureFixture,
) -> None:
    async def fail() -> None:
        raise RuntimeError(f"broke on {EMAIL}")

    outbox.on_send = fail

    await send_totp_disabled_email(
        settings=EMAIL_SETTINGS, branding=BRANDING, user_id=uuid.uuid4(), email=EMAIL, disabled_at=DISABLED_AT,
    )

    assert "error=RuntimeError" in caplog.text
    assert EMAIL not in caplog.text


@pytest.mark.asyncio
async def test_the_owner_is_told_even_if_the_audit_write_then_fails(
    stack: RealAuthStack, outbox: _Outbox, monkeypatch: pytest.MonkeyPatch,
) -> None:
    user, secret, _ = await stack.add_user_with_2fa()

    async def fail(*_: Any, **__: Any) -> None:
        raise RuntimeError("audit write failed")

    monkeypatch.setattr(AccountGuardService, "record_success", fail)

    with pytest.raises(RuntimeError, match="audit write failed"):
        await _disable(stack, user.id, current_code(secret))
    await drain_tracked()

    assert [to for to, _, _ in outbox.sent] == [[user.email]]
