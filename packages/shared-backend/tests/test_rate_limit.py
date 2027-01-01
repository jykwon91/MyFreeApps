"""Unit tests for ``platform_shared.core.rate_limit``.

These tests cover the pure / app-agnostic surface promoted in PR M6:

  * ``RateLimiter`` token-bucket math, time-window expiry, generic 429
    body
  * ``ClientNetworkLimiter`` — a budget per network plus one per IPv6 /48
  * ``email_domain_from_request`` PII-safe parsing
  * ``make_require_turnstile`` factory
  * ``make_check_login_ip_limit`` factory — including the
    ``LOGIN_BLOCKED_RATE_LIMIT`` audit event written on block
  * ``make_check_account_not_locked`` factory

App-level integration (the bound dependencies under MBK's
``app.core.rate_limit`` namespace, FastAPI router wiring, and the
fastapi-users glue) stays in MBK — those tests need MBK's User model,
auth backend, and audit listener.
"""
from __future__ import annotations

import time
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException, Request
from fastapi.datastructures import Headers
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.auth_events import AuthEventType
from platform_shared.core.auth_messages import RATE_LIMIT_GENERIC_DETAIL
from platform_shared.core.client_network_constants import CLIENT_NETWORK_WIDE_BUDGET_MULTIPLIER
from platform_shared.core.rate_limit import (
    ClientNetworkLimiter,
    RateLimiter,
    check_user_rate_limit,
    email_domain_from_request,
    make_check_account_not_locked,
    make_check_login_ip_limit,
    make_require_turnstile,
)
from platform_shared.db.models.auth_event import AuthEvent


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_request(
    *,
    ip: str = "1.2.3.4",
    headers: dict[str, str] | None = None,
    login_email: str | None = None,
) -> MagicMock:
    """Build a minimal MagicMock that satisfies the bits of ``Request`` we
    introspect (``headers``, ``client.host``, ``state.login_email``).

    Uses a real :class:`fastapi.datastructures.Headers` so case-insensitive
    lookups (``X-Turnstile-Token`` vs ``x-turnstile-token``) behave like
    a real request.
    """
    request = MagicMock(spec=Request)
    request.headers = Headers({"user-agent": "TestAgent/1.0", **(headers or {})})
    request.client = MagicMock()
    request.client.host = ip
    request.state = MagicMock(spec=[])
    if login_email is not None:
        request.state.login_email = login_email
    return request


def _make_credentials(email: str, password: str = "anything") -> OAuth2PasswordRequestForm:
    form = MagicMock(spec=OAuth2PasswordRequestForm)
    form.username = email
    form.password = password
    return form


async def _events(db: AsyncSession) -> list[AuthEvent]:
    return list((await db.execute(select(AuthEvent))).scalars().all())


# ---------------------------------------------------------------------------
# RateLimiter — pure token-bucket math
# ---------------------------------------------------------------------------

class TestRateLimiter:
    def test_allows_up_to_max(self) -> None:
        limiter = RateLimiter(max_attempts=3, window_seconds=60)
        for _ in range(3):
            limiter.check("ip1")

    def test_blocks_after_max(self) -> None:
        limiter = RateLimiter(max_attempts=3, window_seconds=60)
        for _ in range(3):
            limiter.check("ip1")
        with pytest.raises(HTTPException) as exc_info:
            limiter.check("ip1")
        assert exc_info.value.status_code == 429
        assert exc_info.value.detail == RATE_LIMIT_GENERIC_DETAIL

    def test_try_acquire_answers_instead_of_raising(self) -> None:
        limiter = RateLimiter(max_attempts=2, window_seconds=60)
        assert limiter.try_acquire("ip1")
        assert limiter.try_acquire("ip1")
        assert not limiter.try_acquire("ip1")
        assert limiter.try_acquire("ip2")

    def test_try_acquire_and_check_share_one_budget(self) -> None:
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        assert limiter.try_acquire("ip1")
        with pytest.raises(HTTPException):
            limiter.check("ip1")

    def test_a_refused_try_acquire_records_nothing(self) -> None:
        """Refused tries don't extend the wait: the slot frees a window after the one taken."""
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        clock = MagicMock(return_value=1000.0)
        with patch("platform_shared.core.rate_limiter.time.monotonic", clock):
            assert limiter.try_acquire("ip1")
            clock.return_value = 1050.0
            assert not limiter.try_acquire("ip1")
            clock.return_value = 1061.0
            assert limiter.try_acquire("ip1")

    def test_stale_keys_are_dropped_once_there_are_many(self) -> None:
        """Keys a window old are forgotten, so one-off keys can't grow memory forever."""
        limiter = RateLimiter(max_attempts=5, window_seconds=60)
        clock = MagicMock(return_value=1000.0)
        with patch("platform_shared.core.rate_limiter.time.monotonic", clock):
            for n in range(101):
                assert limiter.try_acquire(f"ip{n}")
            assert len(limiter._buckets) == 101
            clock.return_value = 1061.0
            limiter.check("late")
        assert list(limiter._buckets) == ["late"]

    def test_independent_keys(self) -> None:
        limiter = RateLimiter(max_attempts=2, window_seconds=60)
        limiter.check("ip1")
        limiter.check("ip1")
        # ip2 should still be allowed
        limiter.check("ip2")

    def test_single_attempt_limit(self) -> None:
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        limiter.check("ip1")
        with pytest.raises(HTTPException) as exc_info:
            limiter.check("ip1")
        assert exc_info.value.status_code == 429

    def test_zero_window_expires_immediately(self) -> None:
        """With ``window_seconds=0`` every entry is stale by the next check."""
        limiter = RateLimiter(max_attempts=1, window_seconds=0)
        limiter.check("ip1")
        # Next call succeeds because the window already passed.
        limiter.check("ip1")

    def test_blocked_response_uses_generic_detail(self) -> None:
        """The 429 body must be the shared generic string — no info leak.

        If this string ever diverges across gates, an attacker can probe
        which gate fired and therefore whether their target account is
        currently locked.
        """
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        limiter.check("ip1")
        with pytest.raises(HTTPException) as exc_info:
            limiter.check("ip1")
        assert exc_info.value.detail == RATE_LIMIT_GENERIC_DETAIL

    def test_retry_after_is_none_until_limited(self) -> None:
        limiter = RateLimiter(max_attempts=2, window_seconds=60)
        assert limiter.retry_after_seconds("ip1") is None
        limiter.check("ip1")
        assert limiter.retry_after_seconds("ip1") is None

    def test_retry_after_counts_down_from_the_window(self) -> None:
        limiter = RateLimiter(max_attempts=2, window_seconds=60)
        limiter.check("ip1")
        limiter.check("ip1")
        retry_after = limiter.retry_after_seconds("ip1")
        assert retry_after is not None
        assert 1 <= retry_after <= 60

    def test_retry_after_records_nothing(self) -> None:
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        for _ in range(5):
            assert limiter.retry_after_seconds("ip1") is None
        limiter.check("ip1")
        assert limiter.retry_after_seconds("ip2") is None

    def test_retry_after_clears_when_the_window_passes(self) -> None:
        limiter = RateLimiter(max_attempts=1, window_seconds=0)
        limiter.check("ip1")
        assert limiter.retry_after_seconds("ip1") is None


# ---------------------------------------------------------------------------
# email_domain_from_request — PII-safe parsing
# ---------------------------------------------------------------------------

    def test_reset_forgets_every_key(self) -> None:
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        limiter.check("a")
        limiter.check("b")

        limiter.reset()

        limiter.check("a")
        limiter.check("b")
        with pytest.raises(HTTPException):
            limiter.check("a")

    def test_its_budget_can_be_read(self) -> None:
        limiter = RateLimiter(max_attempts=7, window_seconds=90)
        assert (limiter.max_attempts, limiter.window_seconds) == (7, 90)


def _from(ip: str) -> MagicMock:
    return _make_request(ip=ip)


class TestClientNetworkLimiter:
    def test_the_wide_budget_defaults_to_a_multiple_of_the_network_budget(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=4, window_seconds=60)
        assert limiter.max_attempts == 4
        assert limiter.wide_max_attempts == 4 * CLIENT_NETWORK_WIDE_BUDGET_MULTIPLIER
        assert limiter.window_seconds == 60

    def test_a_wide_budget_below_the_network_budget_is_refused(self) -> None:
        with pytest.raises(ValueError):
            ClientNetworkLimiter(max_attempts=5, window_seconds=60, wide_max_attempts=4)

    @pytest.mark.parametrize("max_attempts", [0, -1])
    def test_a_budget_that_refuses_every_request_is_refused(self, max_attempts: int) -> None:
        with pytest.raises(ValueError, match="max_attempts"):
            ClientNetworkLimiter(max_attempts=max_attempts, window_seconds=60)

    def test_wide_network_only_is_one_budget_per_48(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=3, window_seconds=60, wide_network_only=True)
        assert limiter.max_attempts == limiter.wide_max_attempts == 3
        for n in range(3):
            limiter.check(_from(f"2001:db8:1:{n}::1"))  # a fresh /64 each time gets no fresh budget
        with pytest.raises(HTTPException):
            limiter.check(_from("2001:db8:1:9::1"))
        limiter.check(_from("2001:db8:2::1"))  # another /48
        assert limiter.wide_network_is_full(_from("2001:db8:1::1"))

    def test_wide_network_only_takes_no_second_budget(self) -> None:
        with pytest.raises(ValueError, match="one budget"):
            ClientNetworkLimiter(max_attempts=3, window_seconds=60, wide_max_attempts=9, wide_network_only=True)

    def test_one_64_gets_its_own_budget(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=2, window_seconds=60)
        limiter.check(_from("2001:db8:1:2::1"))
        limiter.check(_from("2001:db8:1:2::2"))
        with pytest.raises(HTTPException) as refused:
            limiter.check(_from("2001:db8:1:2::3"))
        assert refused.value.status_code == 429
        assert refused.value.detail == RATE_LIMIT_GENERIC_DETAIL

    def test_rotating_64s_in_one_48_share_the_wide_budget(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=2, window_seconds=60, wide_max_attempts=3)
        for subnet in range(3):
            limiter.check(_from(f"2001:db8:1:{subnet:x}::1"))
        with pytest.raises(HTTPException) as refused:
            limiter.check(_from("2001:db8:1:ff::1"))
        assert refused.value.detail == RATE_LIMIT_GENERIC_DETAIL
        limiter.check(_from("2001:db8:2::1"))  # another /48

    def test_one_hammering_64_cannot_use_up_its_neighbours_wide_budget(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=2, window_seconds=60, wide_max_attempts=4)
        for _ in range(10):
            try:
                limiter.check(_from("2001:db8:1:1::1"))
            except HTTPException:
                pass
        limiter.check(_from("2001:db8:1:2::1"))
        limiter.check(_from("2001:db8:1:2::2"))

    def test_a_refusal_for_a_full_48_does_not_spend_the_networks_budget(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=2, window_seconds=60, wide_max_attempts=2)
        limiter.check(_from("2001:db8:1:1::1"))
        limiter.check(_from("2001:db8:1:2::1"))
        for _ in range(5):
            with pytest.raises(HTTPException):
                limiter.check(_from("2001:db8:1:3::1"))
        assert limiter.retry_after_seconds(_from("2001:db8:1:3::1")) is not None
        assert limiter._network.retry_after_seconds("2001:db8:1:3::/64") is None

    def test_an_ipv4_client_is_refused_by_its_own_budget_only(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=2, window_seconds=60, wide_max_attempts=2)
        limiter.check(_from("203.0.113.1"))
        limiter.check(_from("203.0.113.1"))
        with pytest.raises(HTTPException):
            limiter.check(_from("203.0.113.1"))
        limiter.check(_from("203.0.113.2"))
        limiter.check(_from("203.0.113.2"))

    def test_retry_after_is_none_until_either_budget_is_full_and_records_nothing(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=1, window_seconds=60, wide_max_attempts=2)
        assert limiter.retry_after_seconds(_from("2001:db8:1:1::1")) is None
        limiter.check(_from("2001:db8:1:1::1"))
        assert limiter.retry_after_seconds(_from("2001:db8:1:1::1")) is not None
        assert limiter.retry_after_seconds(_from("2001:db8:1:2::1")) is None
        limiter.check(_from("2001:db8:1:2::1"))
        assert limiter.retry_after_seconds(_from("2001:db8:1:3::1")) is not None

    def test_wide_network_is_full_only_when_the_48_refuses_and_records_nothing(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=1, window_seconds=60, wide_max_attempts=2)
        limiter.check(_from("2001:db8:1:1::1"))
        assert limiter.wide_network_is_full(_from("2001:db8:1:1::1")) is False  # its /64 is full
        limiter.check(_from("2001:db8:1:2::1"))
        for _ in range(3):
            assert limiter.wide_network_is_full(_from("2001:db8:1:3::1")) is True
        assert limiter.wide_network_is_full(_from("2001:db8:2::1")) is False
        limiter.check(_from("2001:db8:2::1"))

    def test_reset_clears_both_budgets(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=1, window_seconds=60, wide_max_attempts=2)
        limiter.check(_from("2001:db8:1:1::1"))
        limiter.check(_from("2001:db8:1:2::1"))

        limiter.reset()

        limiter.check(_from("2001:db8:1:1::1"))
        limiter.check(_from("2001:db8:1:3::1"))


class TestCheckUserRateLimit:
    def test_users_have_separate_budgets(self) -> None:
        limiter = RateLimiter(max_attempts=2, window_seconds=300)
        first, second = uuid.uuid4(), uuid.uuid4()

        check_user_rate_limit(first, limiter)
        check_user_rate_limit(first, limiter)
        with pytest.raises(HTTPException) as exc:
            check_user_rate_limit(first, limiter)
        assert exc.value.status_code == 429

        check_user_rate_limit(second, limiter)

    def test_every_limiter_is_applied(self) -> None:
        short = RateLimiter(max_attempts=5, window_seconds=60)
        long = RateLimiter(max_attempts=2, window_seconds=3600)
        user = uuid.uuid4()

        check_user_rate_limit(user, short, long)
        check_user_rate_limit(user, short, long)
        with pytest.raises(HTTPException):
            check_user_rate_limit(user, short, long)

    def test_burst_refused_by_short_window_does_not_charge_long_window(self) -> None:
        short = RateLimiter(max_attempts=1, window_seconds=60)
        long = RateLimiter(max_attempts=3, window_seconds=3600)
        user = uuid.uuid4()

        check_user_rate_limit(user, short, long)
        for _ in range(5):
            with pytest.raises(HTTPException):
                check_user_rate_limit(user, short, long)

        # Only the one admitted call was charged to the hourly window.
        long.check(str(user))
        long.check(str(user))
        with pytest.raises(HTTPException):
            long.check(str(user))


class TestEmailDomainFromRequest:
    def test_returns_none_when_state_has_no_login_email(self) -> None:
        request = _make_request()
        assert email_domain_from_request(request) is None

    def test_returns_none_for_non_string_login_email(self) -> None:
        request = _make_request()
        request.state.login_email = 12345  # not a string
        assert email_domain_from_request(request) is None

    def test_returns_none_when_no_at_sign(self) -> None:
        request = _make_request(login_email="not-an-email")
        assert email_domain_from_request(request) is None

    def test_returns_lowercased_domain(self) -> None:
        request = _make_request(login_email="User@Example.COM")
        assert email_domain_from_request(request) == "example.com"

    def test_never_returns_full_email(self) -> None:
        """Helper must NEVER leak the local part — only the domain."""
        request = _make_request(login_email="alice.smith@bigcorp.test")
        domain = email_domain_from_request(request)
        assert domain == "bigcorp.test"
        assert "alice" not in (domain or "")


# ---------------------------------------------------------------------------
# make_require_turnstile factory
# ---------------------------------------------------------------------------

class TestMakeRequireTurnstile:
    async def test_binding_forwarded_to_verify_only_when_set(self) -> None:
        verify = AsyncMock(return_value=(True, []))
        hosts = frozenset({"a.example"})
        dep = make_require_turnstile(
            lambda: "secret", verify=verify, expected_action="act", expected_hostnames=hosts,
        )
        await dep(_make_request(headers={"X-Turnstile-Token": "tok"}))
        kwargs = verify.await_args.kwargs
        assert kwargs["expected_action"] == "act"
        assert kwargs["expected_hostnames"] == hosts

        plain = AsyncMock(return_value=(True, []))
        await make_require_turnstile(lambda: "secret", verify=plain)(
            _make_request(headers={"X-Turnstile-Token": "tok"}),
        )
        assert "expected_action" not in plain.await_args.kwargs
        assert "expected_hostnames" not in plain.await_args.kwargs

    async def test_binding_mismatch_returns_400(self) -> None:
        verify = AsyncMock(return_value=(False, ["action-mismatch"]))
        dep = make_require_turnstile(lambda: "secret", verify=verify, expected_action="act")
        with pytest.raises(HTTPException) as exc_info:
            await dep(_make_request(headers={"X-Turnstile-Token": "tok"}))
        assert exc_info.value.status_code == 400
        assert exc_info.value.detail == "captcha_verification_failed"

    async def test_provider_outage_raises_503_unavailable(self) -> None:
        verify = AsyncMock(return_value=(False, ["provider-unavailable"]))
        dep = make_require_turnstile(lambda: "secret", verify=verify)

        with pytest.raises(HTTPException) as exc_info:
            await dep(_make_request(headers={"X-Turnstile-Token": "tok"}))
        assert exc_info.value.status_code == 503
        assert exc_info.value.detail == "captcha_service_unavailable"

    async def test_dev_mode_passes_without_token(self) -> None:
        """Empty secret_key (dev / CI) skips the check entirely."""
        verify = AsyncMock(return_value=(True, []))
        dep = make_require_turnstile(lambda: "", verify=verify)

        request = _make_request()
        await dep(request)  # must not raise
        verify.assert_not_awaited()

    async def test_missing_token_header_raises_400(self) -> None:
        verify = AsyncMock(return_value=(True, []))
        dep = make_require_turnstile(lambda: "secret", verify=verify)

        request = _make_request()
        with pytest.raises(HTTPException) as exc_info:
            await dep(request)
        assert exc_info.value.status_code == 400
        assert exc_info.value.detail == "Captcha token required"
        verify.assert_not_awaited()

    async def test_invalid_token_raises_400(self) -> None:
        verify = AsyncMock(return_value=(False, []))
        dep = make_require_turnstile(lambda: "secret", verify=verify)

        request = _make_request(headers={"x-turnstile-token": "bad"})
        with pytest.raises(HTTPException) as exc_info:
            await dep(request)
        assert exc_info.value.status_code == 400
        assert exc_info.value.detail == "captcha_verification_failed"

    async def test_misconfigured_secret_raises_503(self) -> None:
        """``invalid-input-secret`` is a config bug, not a user failure —
        surface as 503 so ops gets paged instead of blaming the visitor."""
        verify = AsyncMock(return_value=(False, ["invalid-input-secret"]))
        dep = make_require_turnstile(lambda: "secret", verify=verify)

        request = _make_request(headers={"x-turnstile-token": "anything"})
        with pytest.raises(HTTPException) as exc_info:
            await dep(request)
        assert exc_info.value.status_code == 503
        assert exc_info.value.detail == "captcha_service_misconfigured"

    async def test_expired_token_raises_400_retry(self) -> None:
        """``timeout-or-duplicate`` is user-recoverable — retry with a
        fresh token."""
        verify = AsyncMock(return_value=(False, ["timeout-or-duplicate"]))
        dep = make_require_turnstile(lambda: "secret", verify=verify)

        request = _make_request(headers={"x-turnstile-token": "expired"})
        with pytest.raises(HTTPException) as exc_info:
            await dep(request)
        assert exc_info.value.status_code == 400
        assert exc_info.value.detail == "captcha_expired_please_retry"

    async def test_valid_token_passes(self) -> None:
        verify = AsyncMock(return_value=(True, []))
        dep = make_require_turnstile(lambda: "secret", verify=verify)

        request = _make_request(headers={"x-turnstile-token": "good"})
        await dep(request)  # must not raise
        verify.assert_awaited_once_with(
            "good", "1.2.3.4", secret_key="secret",
        )

    async def test_secret_key_provider_is_called_per_request(self) -> None:
        """The provider is read on every request so callers can dynamically
        toggle Turnstile (e.g. tests that ``patch.object(settings, …)``)."""
        provider_calls = 0

        def _provider() -> str:
            nonlocal provider_calls
            provider_calls += 1
            return ""  # stays in dev mode

        verify = AsyncMock(return_value=(True, []))
        dep = make_require_turnstile(_provider, verify=verify)

        request = _make_request()
        await dep(request)
        await dep(request)
        await dep(request)

        assert provider_calls == 3

    async def test_uses_x_forwarded_for_as_remote_ip(self) -> None:
        """Reverse-proxy deployments rely on ``X-Forwarded-For`` for the
        real caller IP — that's what gets sent to Cloudflare."""
        verify = AsyncMock(return_value=(True, []))
        dep = make_require_turnstile(lambda: "secret", verify=verify)

        request = _make_request(
            headers={
                "x-turnstile-token": "good",
                "x-forwarded-for": "203.0.113.5, 10.0.0.1",
            },
        )
        await dep(request)
        verify.assert_awaited_once_with(
            "good", "203.0.113.5", secret_key="secret",
        )


# ---------------------------------------------------------------------------
# make_check_login_ip_limit factory
# ---------------------------------------------------------------------------

class TestMakeCheckLoginIpLimit:
    async def test_under_limit_does_not_block_or_log(self, db: AsyncSession) -> None:
        log_event = AsyncMock()
        limiter = RateLimiter(max_attempts=5, window_seconds=60)
        dep = make_check_login_ip_limit(limiter, log_event=log_event)

        request = _make_request(ip="1.2.3.4")
        await dep(request, db)

        log_event.assert_not_awaited()
        assert (await _events(db)) == []

    async def test_over_limit_raises_429_with_generic_detail(self, db: AsyncSession) -> None:
        log_event = AsyncMock()
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        dep = make_check_login_ip_limit(limiter, log_event=log_event)

        request = _make_request(ip="9.9.9.9")
        await dep(request, db)  # seeds the bucket

        with pytest.raises(HTTPException) as exc_info:
            await dep(request, db)
        assert exc_info.value.status_code == 429
        assert exc_info.value.detail == RATE_LIMIT_GENERIC_DETAIL

    async def test_extra_metadata_goes_on_the_row(self, db: AsyncSession) -> None:
        log_event = AsyncMock()
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        dep = make_check_login_ip_limit(limiter, log_event=log_event, extra_metadata={"gate": "totp"})

        request = _make_request(ip="9.9.9.9")
        await dep(request, db)  # seeds the bucket
        with pytest.raises(HTTPException):
            await dep(request, db)

        assert log_event.await_args.kwargs["metadata"]["gate"] == "totp"
        assert log_event.await_args.kwargs["metadata"]["ip"] == "9.9.9.9"

    async def test_block_writes_audit_event_with_ip_metadata(self, db: AsyncSession) -> None:
        """Using the real ``log_auth_event`` (default seam) — verifies the
        full row shape, including the ``LOGIN_BLOCKED_RATE_LIMIT`` event
        type, ``user_id=None``, and ``ip`` in metadata.
        """
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        dep = make_check_login_ip_limit(limiter)

        request = _make_request(ip="203.0.113.42")
        await dep(request, db)  # seed
        with pytest.raises(HTTPException):
            await dep(request, db)  # block → writes event + commits

        rows = await _events(db)
        rate_limit_rows = [
            r for r in rows
            if r.event_type == AuthEventType.LOGIN_BLOCKED_RATE_LIMIT
        ]
        assert len(rate_limit_rows) == 1
        ev = rate_limit_rows[0]
        assert ev.user_id is None
        assert ev.succeeded is False
        assert ev.ip_address == "203.0.113.42"
        assert ev.event_metadata.get("ip") == "203.0.113.42"
        # Anonymous block — no email_domain unless caller stashed one.
        assert "email_domain" not in ev.event_metadata
        # Full email must NEVER reach the audit row (PII guard).
        assert "email" not in ev.event_metadata
        assert "password" not in ev.event_metadata

    async def test_block_includes_email_domain_when_stashed(self, db: AsyncSession) -> None:
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        dep = make_check_login_ip_limit(limiter)

        request = _make_request(ip="198.51.100.7", login_email="user@example.com")
        await dep(request, db)  # seed
        with pytest.raises(HTTPException):
            await dep(request, db)

        rows = await _events(db)
        ev = next(r for r in rows if r.event_type == AuthEventType.LOGIN_BLOCKED_RATE_LIMIT)
        assert ev.event_metadata.get("email_domain") == "example.com"
        assert ev.event_metadata.get("ip") == "198.51.100.7"

    async def test_rotating_addresses_in_one_ipv6_64_share_one_login_budget(self, db: AsyncSession) -> None:
        log_event = AsyncMock()
        limiter = RateLimiter(max_attempts=3, window_seconds=60)
        dep = make_check_login_ip_limit(limiter, log_event=log_event)

        for host in range(1, 4):
            await dep(_make_request(ip=f"2001:db8:1:2::{host}"), db)
        with pytest.raises(HTTPException) as exc_info:
            await dep(_make_request(ip="2001:db8:1:2:abcd::99"), db)

        assert exc_info.value.status_code == 429
        await dep(_make_request(ip="2001:db8:1:3::1"), db)  # another /64 has its own budget

    async def test_totp_gate_shares_the_budget_across_one_64(self, db: AsyncSession) -> None:
        log_event = AsyncMock()
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        dep = make_check_login_ip_limit(limiter, log_event=log_event, extra_metadata={"gate": "totp"})

        await dep(_make_request(ip="2001:db8:5:6::1"), db)
        with pytest.raises(HTTPException):
            await dep(_make_request(ip="2001:db8:5:6::2"), db)

    async def test_a_blocked_ipv6_login_audits_the_exact_address_not_the_network(self, db: AsyncSession) -> None:
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        dep = make_check_login_ip_limit(limiter)

        await dep(_make_request(ip="2001:db8:1:2::1"), db)
        with pytest.raises(HTTPException):
            await dep(_make_request(ip="2001:db8:1:2::77"), db)

        ev = next(r for r in await _events(db) if r.event_type == AuthEventType.LOGIN_BLOCKED_RATE_LIMIT)
        assert ev.ip_address == "2001:db8:1:2::77"
        assert ev.event_metadata.get("ip") == "2001:db8:1:2::77"
        assert ev.event_metadata.get("network") == "2001:db8:1:2::/64"

    async def test_an_ipv4_block_audits_the_address_as_its_network(self, db: AsyncSession) -> None:
        log_event = AsyncMock()
        dep = make_check_login_ip_limit(RateLimiter(max_attempts=1, window_seconds=60), log_event=log_event)

        await dep(_make_request(ip="203.0.113.9"), db)
        with pytest.raises(HTTPException):
            await dep(_make_request(ip="203.0.113.9"), db)

        metadata = log_event.await_args.kwargs["metadata"]
        assert (metadata["ip"], metadata["network"]) == ("203.0.113.9", "203.0.113.9")

    async def test_a_client_network_limiter_also_limits_the_48(self, db: AsyncSession) -> None:
        log_event = AsyncMock()
        limiter = ClientNetworkLimiter(max_attempts=2, window_seconds=60, wide_max_attempts=3)
        dep = make_check_login_ip_limit(limiter, log_event=log_event, extra_metadata={"gate": "totp"})

        for subnet in range(3):
            await dep(_make_request(ip=f"2001:db8:1:{subnet:x}::1"), db)
        with pytest.raises(HTTPException) as refused:
            await dep(_make_request(ip="2001:db8:1:ff::7"), db)

        assert refused.value.detail == RATE_LIMIT_GENERIC_DETAIL
        assert log_event.await_args.kwargs["metadata"] == {
            "ip": "2001:db8:1:ff::7",
            "network": "2001:db8:1:ff::/64",
            "wide_network": "2001:db8:1::/48",
            "gate": "totp",
        }
        await dep(_make_request(ip="2001:db8:2::1"), db)  # another /48

    async def test_a_block_by_the_networks_own_budget_names_no_48(self, db: AsyncSession) -> None:
        log_event = AsyncMock()
        limiter = ClientNetworkLimiter(max_attempts=2, window_seconds=60)
        dep = make_check_login_ip_limit(limiter, log_event=log_event)

        for host in range(1, 3):
            await dep(_make_request(ip=f"2001:db8:1:2::{host}"), db)
        with pytest.raises(HTTPException):
            await dep(_make_request(ip="2001:db8:1:2::9"), db)

        assert log_event.await_args.kwargs["metadata"] == {
            "ip": "2001:db8:1:2::9",
            "network": "2001:db8:1:2::/64",
        }

    async def test_an_ipv4_mapped_address_counts_against_the_ipv4_client(self, db: AsyncSession) -> None:
        log_event = AsyncMock()
        limiter = RateLimiter(max_attempts=1, window_seconds=60)
        dep = make_check_login_ip_limit(limiter, log_event=log_event)

        await dep(_make_request(ip="203.0.113.5"), db)
        with pytest.raises(HTTPException):
            await dep(_make_request(ip="::ffff:203.0.113.5"), db)
        await dep(_make_request(ip="::ffff:203.0.113.6"), db)  # a different IPv4 client


# ---------------------------------------------------------------------------
# make_check_account_not_locked factory
# ---------------------------------------------------------------------------

class _FakeUser:
    """Minimal ``UserLike`` — only ``locked_until`` is read."""

    def __init__(self, locked_until: datetime | None) -> None:
        self.id = uuid.uuid4()
        self.locked_until = locked_until


class TestMakeCheckAccountNotLocked:
    async def test_locked_account_raises_429(self) -> None:
        future = datetime.now(tz=timezone.utc) + timedelta(minutes=5)
        locked_user = _FakeUser(locked_until=future)
        lookup = AsyncMock(return_value=locked_user)
        dep = make_check_account_not_locked(lookup)

        db = MagicMock(commit=AsyncMock())
        request = MagicMock()
        with patch("platform_shared.core.rate_limit.log_auth_event", AsyncMock()) as logged:
            with pytest.raises(HTTPException) as exc_info:
                await dep(_make_credentials("user@example.com"), db, request)
        assert exc_info.value.status_code == 429
        assert exc_info.value.detail == RATE_LIMIT_GENERIC_DETAIL
        logged.assert_awaited_once_with(
            db,
            event_type=AuthEventType.LOGIN_BLOCKED_LOCKED,
            user_id=locked_user.id,
            request=request,
            succeeded=False,
        )
        db.commit.assert_awaited_once()

    async def test_unlocked_account_does_not_raise(self) -> None:
        unlocked = _FakeUser(locked_until=None)
        lookup = AsyncMock(return_value=unlocked)
        dep = make_check_account_not_locked(lookup)

        await dep(_make_credentials("user@example.com"), MagicMock(), MagicMock())  # must not raise

    async def test_unknown_email_does_not_raise(self) -> None:
        """Unknown email must not raise — leaves it to the auth flow so
        the response is timing-safe with the 'wrong password' branch."""
        lookup = AsyncMock(return_value=None)
        dep = make_check_account_not_locked(lookup)

        await dep(_make_credentials("ghost@example.com"), MagicMock(), MagicMock())  # must not raise

    async def test_expired_lock_does_not_raise(self) -> None:
        past = datetime.now(tz=timezone.utc) - timedelta(seconds=1)
        user = _FakeUser(locked_until=past)
        lookup = AsyncMock(return_value=user)
        dep = make_check_account_not_locked(lookup)

        await dep(_make_credentials("user@example.com"), MagicMock(), MagicMock())  # must not raise

    async def test_user_lookup_called_with_session_and_username(self) -> None:
        unlocked = _FakeUser(locked_until=None)
        lookup = AsyncMock(return_value=unlocked)
        dep = make_check_account_not_locked(lookup)

        fake_db = MagicMock()
        await dep(_make_credentials("user@example.com"), fake_db, MagicMock())

        lookup.assert_awaited_once_with(fake_db, "user@example.com")


# ---------------------------------------------------------------------------
# Regression guard — shared module never imports any app code
# ---------------------------------------------------------------------------

class TestSharedModuleHasNoAppImports:
    def test_rate_limit_module_does_not_import_app(self) -> None:
        """``platform_shared.core.rate_limit`` must stay app-agnostic.

        If a future change re-introduces ``from app.core.config import
        settings`` (or any other ``app.*`` import) the shared package
        will only work inside MyBookkeeper — every other consumer
        breaks at import time. This regression guard fails loudly.
        """
        import platform_shared.core.rate_limit as mod

        source: str = ""
        if mod.__file__:
            with open(mod.__file__, encoding="utf-8") as fh:
                source = fh.read()

        offending = [
            line for line in source.splitlines()
            if line.strip().startswith(("from app.", "import app."))
        ]
        assert offending == [], (
            "platform_shared.core.rate_limit must not import from `app.*`; "
            f"found: {offending}"
        )


def test_a_large_budget_stays_fast_to_spend() -> None:
    """Dropping expired attempts costs only what expired, so a budget of tens of thousands is cheap per request."""
    limiter = RateLimiter(max_attempts=30_000, window_seconds=300)
    started = time.perf_counter()
    for _ in range(30_000):
        limiter.check("one-network")
    assert time.perf_counter() - started < 2
    assert limiter.try_acquire("one-network") is False


def test_many_live_keys_do_not_make_each_check_slower() -> None:
    """A fresh key per request (a new /64 each time) costs the same per check as one key: nothing scans every key."""
    limiter = RateLimiter(max_attempts=5, window_seconds=300)
    for n in range(20_000):
        limiter.check(f"warm-{n}")
    started = time.perf_counter()
    for n in range(20_000):
        limiter.check(f"fresh-{n}")
    assert time.perf_counter() - started < 2


def test_the_key_table_stays_capped_and_forgets_the_key_charged_longest_ago() -> None:
    limiter = RateLimiter(max_attempts=1, window_seconds=300, max_keys=1_000)
    for n in range(10_000):
        assert limiter.try_acquire(f"key-{n}")
    assert len(limiter._buckets) == 1_000
    assert "key-0" not in limiter._buckets
    # Forgotten, so it starts again: the cap fails open for the oldest key, never closed for a new one.
    assert limiter.try_acquire("key-0")
    assert limiter.try_acquire("brand-new")
    assert not limiter.try_acquire("key-9999")


def test_a_refused_try_does_not_keep_a_key_alive() -> None:
    limiter = RateLimiter(max_attempts=1, window_seconds=60)
    clock = MagicMock(return_value=1000.0)
    with patch("platform_shared.core.rate_limiter.time.monotonic", clock):
        assert limiter.try_acquire("busy")
        clock.return_value = 1030.0
        assert not limiter.try_acquire("busy")
        assert limiter.try_acquire("other")
        clock.return_value = 1061.0
        limiter.check("late")
    assert list(limiter._buckets) == ["other", "late"]


def test_a_one_attempt_key_stays_small() -> None:
    """A full table is RATE_LIMITER_MAX_KEYS of these: a deque per key (about 950 bytes) tripled it."""
    import gc
    import tracemalloc

    limiter = RateLimiter(max_attempts=6000, window_seconds=300, max_keys=20_000)
    keys = [f"2001:db8:{n:x}::/64" for n in range(10_000)]
    gc.collect()
    tracemalloc.start()
    try:
        before = tracemalloc.take_snapshot()
        for key in keys:
            limiter.try_acquire(key)
        gc.collect()
        grown = sum(stat.size_diff for stat in tracemalloc.take_snapshot().compare_to(before, "filename"))
    finally:
        tracemalloc.stop()
    assert grown / len(keys) < 400


def test_a_large_budget_expires_in_order_after_the_list_is_compacted() -> None:
    limiter = RateLimiter(max_attempts=1000, window_seconds=60)
    clock = MagicMock(return_value=0.0)
    with patch("platform_shared.core.rate_limiter.time.monotonic", clock):
        for n in range(1000):
            clock.return_value = n * 0.01
            limiter.check("busy")
        assert not limiter.try_acquire("busy")
        # At 65.005 s the attempts made at 0.00-5.00 s (501 of them) are a window old.
        clock.return_value = 65.005
        freed = 0
        while limiter.try_acquire("busy"):
            freed += 1
        assert freed == 501
        assert limiter._buckets["busy"].live() == 1000
        assert limiter.retry_after_seconds("busy") == 1  # the oldest live one, made at 5.01 s


@pytest.mark.parametrize("max_attempts", [0, -1])
def test_a_budget_that_refuses_every_attempt_is_refused(max_attempts: int) -> None:
    with pytest.raises(ValueError, match="max_attempts"):
        RateLimiter(max_attempts=max_attempts, window_seconds=60)


def test_a_key_that_is_never_quiet_keeps_at_most_twice_its_budget() -> None:
    """A key charged in every window (Discord's proxy address) must not grow its list forever."""
    limiter = RateLimiter(max_attempts=50, window_seconds=10)
    clock = MagicMock(return_value=0.0)
    with patch("platform_shared.core.rate_limiter.time.monotonic", clock):
        for step in range(10_000):
            clock.return_value = step * 0.25  # 40 attempts a window, across 250 windows
            limiter.check("busy")
            assert len(limiter._buckets["busy"].timestamps) <= 2 * limiter.max_attempts


def test_charging_an_old_key_again_keeps_it_from_being_the_first_forgotten() -> None:
    limiter = RateLimiter(max_attempts=5, window_seconds=300, max_keys=2)
    limiter.check("first")
    limiter.check("second")
    limiter.check("first")  # now charged more recently than "second"
    limiter.check("third")
    assert list(limiter._buckets) == ["first", "third"]
