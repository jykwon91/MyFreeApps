"""Per-client limits give one IPv6 /64 one budget, its /48 one shared budget, and the
phone lookup one ceiling across every client."""
from __future__ import annotations

import ipaddress

import pytest
from fastapi import HTTPException
from platform_shared.testing.client_network_assertions import (
    assert_client_network_limiters,
    assert_one_budget_per_ipv6_48,
    assert_one_budget_per_ipv6_64,
)
from platform_shared.testing.client_request import client_request

from app.core import rate_limit
from app.core.rate_limit import (
    check_public_lookup_rate_limit,
    check_public_order_rate_limit,
    login_limiter,
    public_lookup_global_limiter,
    public_lookup_limiter,
    public_order_limiter,
    totp_limiter,
)

# Enough distinct IPv4 clients to fill the ceiling many times over.
_MANY_CLIENTS = ipaddress.ip_network("10.20.0.0/16")


async def test_public_ordering_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(check_public_order_rate_limit, public_order_limiter.max_attempts)


async def test_public_ordering_is_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(check_public_order_rate_limit, public_order_limiter.wide_max_attempts)


async def test_phone_lookup_is_one_budget_per_64() -> None:
    await assert_one_budget_per_ipv6_64(check_public_lookup_rate_limit, public_lookup_limiter.max_attempts)


async def test_phone_lookup_is_one_shared_budget_per_48() -> None:
    await assert_one_budget_per_ipv6_48(check_public_lookup_rate_limit, public_lookup_limiter.wide_max_attempts)


async def test_phone_lookups_from_many_networks_stop_at_the_ceiling() -> None:
    ceiling = public_lookup_global_limiter.max_attempts
    for host in range(1, ceiling + 1):
        await check_public_lookup_rate_limit(client_request(forwarded_for=str(_MANY_CLIENTS[host])))

    with pytest.raises(HTTPException) as refused:
        await check_public_lookup_rate_limit(client_request(forwarded_for=str(_MANY_CLIENTS[ceiling + 1])))
    assert refused.value.status_code == 429


async def test_one_network_over_its_budget_does_not_spend_the_ceiling() -> None:
    hammering = client_request(forwarded_for="203.0.113.50")
    for _ in range(public_lookup_limiter.max_attempts):
        await check_public_lookup_rate_limit(hammering)
    for _ in range(public_lookup_global_limiter.max_attempts):
        with pytest.raises(HTTPException):
            await check_public_lookup_rate_limit(hammering)

    others = public_lookup_global_limiter.max_attempts - public_lookup_limiter.max_attempts
    for host in range(1, others + 1):
        await check_public_lookup_rate_limit(client_request(forwarded_for=str(_MANY_CLIENTS[host])))


def test_the_sign_in_and_anonymous_public_limits_also_cap_the_48() -> None:
    assert_client_network_limiters(
        {
            "login_limiter": login_limiter,
            "totp_limiter": totp_limiter,
            "public_order_limiter": public_order_limiter,
            "public_lookup_limiter": public_lookup_limiter,
            "password_reset_limiter": rate_limit.password_reset_limiter,
            "password_reset_submit_limiter": rate_limit.password_reset_submit_limiter,
            "health_limiter": rate_limit.health_limiter,
            "email_verify_limiter": rate_limit.email_verify_limiter,
            "public_read_limiter": rate_limit.public_read_limiter,
        },
    )
