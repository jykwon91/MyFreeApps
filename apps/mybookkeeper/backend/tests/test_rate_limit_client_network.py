"""MBK's per-client limits give one IPv6 /64 one budget, so rotating addresses gets nothing."""
from __future__ import annotations

from collections.abc import Iterator

import pytest
from platform_shared.testing.client_network_assertions import assert_one_budget_per_ipv6_64

from app.core.config import settings
from app.core.rate_limit import (
    check_password_reset_rate_limit,
    check_register_rate_limit,
    check_welcome_manual_unlock_rate_limit,
    password_reset_limiter,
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


async def test_registration_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(check_register_rate_limit, register_limiter._config.max_attempts)


async def test_password_reset_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(
        check_password_reset_rate_limit, password_reset_limiter._config.max_attempts,
    )


async def test_guide_pin_attempts_are_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(
        check_welcome_manual_unlock_rate_limit, welcome_manual_unlock_limiter._config.max_attempts,
    )
