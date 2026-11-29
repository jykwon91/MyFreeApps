"""The network a client IP belongs to, for per-network rate limits."""
from __future__ import annotations

import ipaddress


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


__all__ = ["network_of"]
