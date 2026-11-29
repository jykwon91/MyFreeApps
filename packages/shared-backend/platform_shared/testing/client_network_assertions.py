"""Assert a per-client limit gives one IPv6 /64 one budget, not one per address."""
from __future__ import annotations

import ipaddress
from collections.abc import Awaitable, Callable

import pytest
from fastapi import HTTPException, Request

from platform_shared.testing.client_request import client_request

_ONE_64 = ipaddress.ip_network("2001:db8:1:2::/64")
_ANOTHER_64 = ipaddress.ip_network("2001:db8:1:3::/64")
# Far from the first addresses, so only the /64 is shared.
_ROTATED_HOST = 0xDEAD_BEEF_0000_0001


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

    with pytest.raises(HTTPException) as refused:
        await charge(client_request(forwarded_for=str(_ONE_64[_ROTATED_HOST])))
    assert refused.value.status_code == 429

    await charge(client_request(forwarded_for=str(_ANOTHER_64[1])))


__all__ = ["assert_one_budget_per_ipv6_64"]
