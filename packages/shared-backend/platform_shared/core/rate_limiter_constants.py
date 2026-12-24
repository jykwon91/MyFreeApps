"""How many keys one ``RateLimiter`` remembers."""
from typing import Final

# A caller who uses a fresh key per request (a new IPv6 /64 each time) would otherwise grow a
# limiter's table without bound inside one window. Past this many keys the one charged longest
# ago is forgotten, so memory stays bounded: about 300 bytes a key with one attempt, so roughly
# 15 MB per limiter at the cap.
RATE_LIMITER_MAX_KEYS: Final = 50_000
