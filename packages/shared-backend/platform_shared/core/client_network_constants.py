"""How wide a client network is, for per-client rate limits and lockouts."""
from __future__ import annotations

from typing import Final

# One phone or home is given a whole IPv6 /64 (RFC 6177), so it can send from
# any address in it. An IPv4 client is keyed by its address.
CLIENT_NETWORK_IPV6_PREFIX: Final = 64

# The site a /64 sits in. A /48 holds 65,536 /64s, so a budget per /64 alone
# gives whoever holds one 65,536 budgets. The wide tier charges every /64 in
# the /48 to one shared, larger budget as well. Who holds a /48: a business or
# an ISP's pool for many customers. Home broadband usually gets a /56 to /60
# (16 to 256 /64s) cut from a shared /48, so one home user can use up the /48's
# budget for the neighbours on it (see the multiplier below).
CLIENT_NETWORK_WIDE_IPV6_PREFIX: Final = 48

# The /48's budget, as a multiple of one network's. Five households, or an
# office's subnets, can each use their whole budget at once before the /48
# refuses, while 65,536 rotating /64s get five budgets instead of 65,536. Low
# on purpose: each uvicorn worker keeps its own buckets, so with two workers
# (API_UVICORN_WORKERS) a client can get up to twice either budget.
# Accepted tradeoff: a mobile carrier or ISP can put many subscribers in one
# /48, and one subscriber (or an attacker holding about five /64s there) can
# keep that /48's budget full, so the others get 429 until the window passes.
# A larger multiplier only raises how many /64s that takes, not whether it can
# be done; the alternative, no /48 cap, gives one /48 65,536 budgets.
CLIENT_NETWORK_WIDE_BUDGET_MULTIPLIER: Final = 5
