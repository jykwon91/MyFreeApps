"""How many keys one ``RateLimiter`` remembers."""
from typing import Final

# A caller who uses a fresh key per request (a new IPv6 /64 each time) would otherwise grow a
# limiter's table without bound inside one window. Past this many keys the one charged longest
# ago is forgotten, so the key count stays bounded. Measured with tracemalloc on CPython 3.12
# over 50k fresh /64 keys: about 460 bytes for a key with ONE live attempt, key string included,
# so a table of one-attempt keys is about 3.8 MB at the cap. Each further live attempt adds about
# 32 bytes (a float and its list slot; the list keeps at most twice the live ones), so the total
# also grows with the accepted request rate, which every key's budget bounds. An app holds 23 to
# 69 tables (two per ClientNetworkLimiter) and runs two API workers, so the most every table full
# of one-attempt keys at once could hold is about 0.5 GB (MyBookkeeper).
# Kept this low because forgetting a key only fails open: a real network at that point gets a
# fresh budget, and the /48 tier still caps whoever is rotating /64s.
RATE_LIMITER_MAX_KEYS: Final = 8_192
