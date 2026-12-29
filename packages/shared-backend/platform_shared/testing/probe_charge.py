"""One limiter charge a probed request made."""
from __future__ import annotations

from dataclasses import dataclass

from platform_shared.core.rate_limiter import RateLimiter


@dataclass(frozen=True)
class ProbeCharge:
    """``limiter`` was charged ``key``; ``accepted`` is False when it refused the attempt."""

    limiter: RateLimiter
    key: str
    accepted: bool
