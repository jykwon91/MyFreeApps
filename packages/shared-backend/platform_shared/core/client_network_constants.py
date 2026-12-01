"""How wide a client network is, for per-client rate limits and lockouts."""
from __future__ import annotations

from typing import Final

# One phone or home is given a whole IPv6 /64 (RFC 6177), so it can send from
# any address in it. An IPv4 client is keyed by its address.
CLIENT_NETWORK_IPV6_PREFIX: Final = 64

# The site a /64 sits in. A business, or a home whose ISP hands out a /48, owns
# 65,536 /64s, so a budget per /64 alone gives it 65,536 budgets. The wide tier
# charges every /64 in the /48 to one shared, larger budget as well.
CLIENT_NETWORK_WIDE_IPV6_PREFIX: Final = 48

# The /48's budget, as a multiple of one network's. Five households, or an
# office's subnets, can each use their whole budget at once before the /48
# refuses, while 65,536 rotating /64s get five budgets instead of 65,536. Low
# on purpose: each uvicorn worker keeps its own buckets, so with two workers
# (API_UVICORN_WORKERS) a client can get up to twice either budget.
# Accepted: a mobile carrier can put many subscribers in one /48, and one
# attacker holding about five of its /64s can keep that /48's budget full, so
# co-subscribers get 429 until the window passes. A larger multiplier only
# raises how many /64s that takes, not whether it can be done.
CLIENT_NETWORK_WIDE_BUDGET_MULTIPLIER: Final = 5
