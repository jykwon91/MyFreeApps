"""The network a client IP belongs to, for per-client rate limits and lockouts."""
from __future__ import annotations

import ipaddress

from fastapi import Request

from platform_shared.core.client_network_constants import CLIENT_NETWORK_IPV6_PREFIX
from platform_shared.core.request_utils import get_client_ip


def network_of(ip: str, *, ipv6_prefix: int) -> str:
    """The IP itself (IPv4) or its IPv6 network; an unparseable value as it is.

    One phone or home gets a whole IPv6 /64, so keying a limit by the full
    address would let it send from as many addresses as it likes.
    """
    try:
        address = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    if isinstance(address, ipaddress.IPv6Address):
        # "::ffff:1.2.3.4" is an IPv4 client; its /64 would hold every IPv4 client.
        if address.ipv4_mapped is not None:
            return str(address.ipv4_mapped)
        return str(ipaddress.ip_network(f"{address}/{ipv6_prefix}", strict=False))
    return str(address)


def client_network_key(request: Request) -> str:
    """The key every per-client rate limit and lockout uses for ``request``.

    The caller's IPv4 address or IPv6 /64, so rotating addresses inside one
    network gets no fresh budget. Audit rows and logs keep the exact address
    from ``get_client_ip``; only limiter keys use this.
    """
    return network_of(get_client_ip(request), ipv6_prefix=CLIENT_NETWORK_IPV6_PREFIX)


__all__ = ["client_network_key", "network_of"]
