"""Per-client limits give one IPv6 /64 one budget, and its /48 one shared budget."""
from __future__ import annotations

from platform_shared.testing.client_network_assertions import (
    assert_client_network_limiters,
    assert_one_budget_per_ipv6_48,
    assert_one_budget_per_ipv6_64,
)

from app.core import rate_limit
from app.core.rate_limit import (
    check_register_rate_limit,
    login_limiter,
    register_limiter,
    totp_limiter,
)


async def test_registration_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(check_register_rate_limit, register_limiter.max_attempts)


async def test_registration_is_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(check_register_rate_limit, register_limiter.wide_max_attempts)


def test_the_sign_in_limits_also_cap_the_48() -> None:
    assert_client_network_limiters(
        {
            "login_limiter": login_limiter,
            "totp_limiter": totp_limiter,
            "register_limiter": register_limiter,
            "password_reset_limiter": rate_limit.password_reset_limiter,
            "password_reset_submit_limiter": rate_limit.password_reset_submit_limiter,
            "health_limiter": rate_limit.health_limiter,
            "email_verify_limiter": rate_limit.email_verify_limiter,
            "public_read_limiter": rate_limit.public_read_limiter,
            "image_proxy_limiter": rate_limit.image_proxy_limiter,
        },
    )
