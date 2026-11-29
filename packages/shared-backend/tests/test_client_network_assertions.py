"""The shared limiter assertions pass a correct limit and fail a per-/64-only one."""
from __future__ import annotations

import pytest
from fastapi import Request

from platform_shared.core.client_network import client_network_key
from platform_shared.core.rate_limit import ClientNetworkLimiter, RateLimiter
from platform_shared.testing.client_network_assertions import (
    assert_client_network_limiters,
    assert_one_budget_per_ipv6_48,
    assert_one_budget_per_ipv6_64,
)


def test_two_tier_limiters_pass() -> None:
    assert_client_network_limiters({"login": ClientNetworkLimiter(max_attempts=1, window_seconds=60)})


def test_a_plain_limiter_is_named_in_the_failure() -> None:
    with pytest.raises(AssertionError, match=r"\['register'\]"):
        assert_client_network_limiters(
            {
                "login": ClientNetworkLimiter(max_attempts=1, window_seconds=60),
                "register": RateLimiter(max_attempts=1, window_seconds=60),
            },
        )


async def test_a_two_tier_limit_passes_both_budget_checks() -> None:
    limiter = ClientNetworkLimiter(max_attempts=2, window_seconds=60)

    async def charge(request: Request) -> None:
        limiter.check(request)

    await assert_one_budget_per_ipv6_64(charge, limiter.max_attempts)
    limiter.reset()
    await assert_one_budget_per_ipv6_48(charge, limiter.wide_max_attempts)


async def test_a_per_64_limit_fails_the_48_check() -> None:
    limiter = RateLimiter(max_attempts=2, window_seconds=60)

    async def charge(request: Request) -> None:
        limiter.check(client_network_key(request))

    with pytest.raises(pytest.fail.Exception):
        await assert_one_budget_per_ipv6_48(charge, 10)
