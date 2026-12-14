"""How long a generator waits before trying a rate-limited or failing request again (one rule for every client)."""
from __future__ import annotations

import math

#: The longest a ``Retry-After`` is obeyed: a server asking for more is treated as down.
MAX_RETRY_AFTER_SECONDS = 120.0


def retry_wait_seconds(retry_after: str | None, attempt: int, backoff_seconds: float) -> float:
    """What ``Retry-After`` says (never negative, capped), else ``backoff_seconds`` times the attempt number (1 for the first retry)."""
    try:
        seconds = float(retry_after or "")
    except ValueError:
        return backoff_seconds * attempt
    if not math.isfinite(seconds):
        return backoff_seconds * attempt
    return min(max(seconds, 0.0), MAX_RETRY_AFTER_SECONDS)
