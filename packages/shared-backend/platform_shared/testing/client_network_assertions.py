"""Assert a per-client limit gives one IPv6 /64, and one /48, one budget each."""
from __future__ import annotations

import ipaddress
from collections.abc import Awaitable, Callable, Mapping

import pytest
from fastapi import HTTPException, Request

from platform_shared.core.rate_limit import ClientNetworkLimiter
from platform_shared.testing.client_request import client_request

_ONE_64 = ipaddress.ip_network("2001:db8:1:2::/64")
# Same /48 as _ONE_64: one /64 at full budget leaves its neighbours alone.
_ANOTHER_64 = ipaddress.ip_network("2001:db8:1:3::/64")
# Far from the first addresses, so only the /64 is shared.
_ROTATED_HOST = 0xDEAD_BEEF_0000_0001

_ONE_48 = ipaddress.ip_network("2001:db8:a::/48")
_ANOTHER_48 = ipaddress.ip_network("2001:db8:b::/48")
# A /64 in _ONE_48 that the spending loop never reaches.
_UNUSED_64 = 0xBEEF


def _address_in_64(site: ipaddress.IPv6Network, subnet: int) -> str:
    """The first host of the ``subnet``-th /64 of ``site``."""
    return str(ipaddress.IPv6Address(int(site.network_address) + (subnet << 64) + 1))


async def _assert_refused(charge: Callable[[Request], Awaitable[None]], forwarded_for: str) -> None:
    with pytest.raises(HTTPException) as refused:
        await charge(client_request(forwarded_for=forwarded_for))
    assert refused.value.status_code == 429


async def assert_one_budget_per_ipv6_64(
    charge: Callable[[Request], Awaitable[None]],
    max_attempts: int,
) -> None:
    """Spend ``max_attempts`` from different addresses in one /64, then check the next is refused.

    ``charge`` makes one limited request from the given ``Request`` and raises the
    limiter's ``HTTPException(429)`` when it is over. A different /64 still gets through.
    """
    for host in range(1, max_attempts + 1):
        await charge(client_request(forwarded_for=str(_ONE_64[host])))

    await _assert_refused(charge, str(_ONE_64[_ROTATED_HOST]))

    await charge(client_request(forwarded_for=str(_ANOTHER_64[1])))


async def assert_one_budget_per_ipv6_48(
    charge: Callable[[Request], Awaitable[None]],
    wide_max_attempts: int,
) -> None:
    """Spend ``wide_max_attempts`` from that many /64s in one /48, then check a fresh /64 is refused.

    Each /64 is charged once, so only the /48's budget can run out. A /64 in a
    different /48 still gets through.
    """
    for subnet in range(wide_max_attempts):
        await charge(client_request(forwarded_for=_address_in_64(_ONE_48, subnet)))

    await _assert_refused(charge, _address_in_64(_ONE_48, _UNUSED_64))

    await charge(client_request(forwarded_for=_address_in_64(_ANOTHER_48, 0)))


def assert_client_network_limiters(limiters: Mapping[str, object]) -> None:
    """Assert each limiter, keyed by its name, is a ``ClientNetworkLimiter``.

    A plain ``RateLimiter`` charged with ``client_network_key`` caps one /64
    but not the /48 around it. ``test_conformance_limiters`` requires every app to
    run this over its sign-in and anonymous public limiters.
    """
    plain = sorted(name for name, limiter in limiters.items() if not isinstance(limiter, ClientNetworkLimiter))
    assert not plain, f"These limits must be ClientNetworkLimiter so they also cap the IPv6 /48: {plain}"


__all__ = [
    "assert_client_network_limiters",
    "assert_one_budget_per_ipv6_48",
    "assert_one_budget_per_ipv6_64",
]
