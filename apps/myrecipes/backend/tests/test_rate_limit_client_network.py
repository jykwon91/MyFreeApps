"""Per-client limits give one IPv6 /64 one budget, and its /48 one shared budget."""
from __future__ import annotations

from platform_shared.testing.client_network_assertions import (
    assert_one_budget_per_ipv6_48,
    assert_one_budget_per_ipv6_64,
)

from app.core.rate_limit import check_register_rate_limit, register_limiter


async def test_registration_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(check_register_rate_limit, register_limiter.max_attempts)


async def test_registration_is_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(check_register_rate_limit, register_limiter.wide_max_attempts)
