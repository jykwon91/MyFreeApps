"""The network a client IP belongs to, for per-client rate limits and lockouts."""
from __future__ import annotations

import ipaddress

from fastapi import Request

from platform_shared.core.client_network_constants import (
    CLIENT_NETWORK_IPV6_PREFIX,
    CLIENT_NETWORK_WIDE_IPV6_PREFIX,
)
from platform_shared.core.request_utils import get_client_ip

# "::1.2.3.4" (IPv4-compatible, deprecated by RFC 4291) carries an IPv4 address
# in its low 32 bits, as do "::" and "::1", which are not IPv4 clients.
_IPV4_COMPATIBLE = ipaddress.ip_network("::/96")


def _embedded_ipv4(address: ipaddress.IPv6Address) -> ipaddress.IPv4Address | None:
    """The IPv4 client an IPv6 address stands for, if it stands for one.

    Mapped (::ffff:1.2.3.4), 6to4 (2002:0102:0304::/48) and Teredo
    (2001::/32, the client's public IPv4) addresses all wrap one IPv4 client.
    Their IPv6 networks would hold every such client, so they're keyed by the
    IPv4 address instead.
    """
    if address.ipv4_mapped is not None:
        return address.ipv4_mapped
    if address.sixtofour is not None:
        return address.sixtofour
    if address.teredo is not None:
        return address.teredo[1]
    if address in _IPV4_COMPATIBLE and not (address.is_loopback or address.is_unspecified):
        return ipaddress.IPv4Address(int(address))
    return None


def network_of(ip: str, *, ipv6_prefix: int) -> str:
    """The IP itself (IPv4) or its IPv6 network; an unparseable value as it is.

    One phone or home gets a whole IPv6 /64, so keying a limit by the full
    address would let it send from as many addresses as it likes. Loopback
    and the unspecified address stay as they are rather than share "::/64".
    """
    try:
        address = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    if isinstance(address, ipaddress.IPv4Address):
        return str(address)
    embedded = _embedded_ipv4(address)
    if embedded is not None:
        return str(embedded)
    if address.is_loopback or address.is_unspecified:
        return str(address)
    return str(ipaddress.ip_network(f"{address}/{ipv6_prefix}", strict=False))


def client_network_key(request: Request) -> str:
    """The key every per-client rate limit and lockout uses for ``request``.

    The caller's IPv4 address or IPv6 /64, so rotating addresses inside one
    network gets no fresh budget. Audit rows and logs keep the exact address
    from ``get_client_ip``; only limiter keys use this.
    """
    return network_of(get_client_ip(request), ipv6_prefix=CLIENT_NETWORK_IPV6_PREFIX)


def client_wide_network_key(request: Request) -> str:
    """The key for the wider budget a client's /64 shares with its /48.

    Rotating /64s inside one /48 gets a fresh ``client_network_key`` budget
    each time; this key stays the same. An IPv4 client gets its address, the
    same as ``client_network_key``.
    """
    return network_of(get_client_ip(request), ipv6_prefix=CLIENT_NETWORK_WIDE_IPV6_PREFIX)


__all__ = ["client_network_key", "client_wide_network_key", "network_of"]
