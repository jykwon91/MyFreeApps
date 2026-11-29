"""Per-client limits give one IPv6 /64 one budget, so rotating addresses gets nothing."""
from __future__ import annotations

from platform_shared.testing.client_network_assertions import assert_one_budget_per_ipv6_64

from app.core.rate_limit import check_register_rate_limit, register_limiter


async def test_registration_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(check_register_rate_limit, register_limiter._config.max_attempts)
