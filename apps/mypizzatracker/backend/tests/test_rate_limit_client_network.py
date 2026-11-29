"""Per-client limits give one IPv6 /64 one budget, so rotating addresses gets nothing."""
from __future__ import annotations

from platform_shared.testing.client_network_assertions import assert_one_budget_per_ipv6_64

from app.core.rate_limit import (
    check_public_lookup_rate_limit,
    check_public_order_rate_limit,
    public_lookup_limiter,
    public_order_limiter,
)


async def test_public_ordering_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(check_public_order_rate_limit, public_order_limiter._config.max_attempts)


async def test_phone_lookup_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(check_public_lookup_rate_limit, public_lookup_limiter._config.max_attempts)
