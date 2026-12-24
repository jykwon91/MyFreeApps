"""How many keys one ``RateLimiter`` remembers."""
from typing import Final

# A caller who uses a fresh key per request (a new IPv6 /64 each time) would otherwise grow a
# limiter's table without bound inside one window. Past this many keys the one charged longest
# ago is forgotten, so memory stays bounded. Measured with tracemalloc on CPython 3.12 over 50k
# fresh /64 keys with one attempt each: about 460 bytes a key, key string included, so a full
# table is about 3.8 MB. An app holds 23 to 69 tables (two per ClientNetworkLimiter) and runs two
# API workers, so the most every table full at once could hold is about 0.5 GB (MyBookkeeper).
# Kept this low because forgetting a key only fails open: a real network at that point gets a
# fresh budget, and the /48 tier still caps whoever is rotating /64s.
RATE_LIMITER_MAX_KEYS: Final = 8_192
