"""How wide a client network is, for per-client rate limits and lockouts."""
from __future__ import annotations

from typing import Final

# One phone or home is given a whole IPv6 /64 (RFC 6177), so it can send from
# any address in it. An IPv4 client is keyed by its address.
CLIENT_NETWORK_IPV6_PREFIX: Final = 64
