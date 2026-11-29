"""MBK's per-client limits give one IPv6 /64 one budget, and its /48 one shared budget."""
from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi import Request
from platform_shared.testing.client_network_assertions import (
    assert_one_budget_per_ipv6_48,
    assert_one_budget_per_ipv6_64,
)

from app.core.config import settings
from app.core.rate_limit import (
    check_password_reset_rate_limit,
    check_register_rate_limit,
    check_welcome_manual_unlock_not_blocked,
    password_reset_limiter,
    record_failed_welcome_manual_unlock,
    register_limiter,
    welcome_manual_unlock_limiter,
)

_LIMITERS = (register_limiter, password_reset_limiter, welcome_manual_unlock_limiter)


@pytest.fixture(autouse=True)
def _fresh_limiters(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setattr(settings, "turnstile_secret_key", "")
    for limiter in _LIMITERS:
        limiter.reset()
    yield
    for limiter in _LIMITERS:
        limiter.reset()


async def _wrong_pin(request: Request) -> None:
    """What the unlock route does for a wrong PIN."""
    await check_welcome_manual_unlock_not_blocked(request)
    record_failed_welcome_manual_unlock(request)


async def test_registration_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(check_register_rate_limit, register_limiter.max_attempts)


async def test_registration_is_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(check_register_rate_limit, register_limiter.wide_max_attempts)


async def test_password_reset_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(
        check_password_reset_rate_limit, password_reset_limiter.max_attempts,
    )


async def test_password_reset_is_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(
        check_password_reset_rate_limit, password_reset_limiter.wide_max_attempts,
    )


async def test_wrong_guide_pins_are_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(_wrong_pin, welcome_manual_unlock_limiter.max_attempts)
