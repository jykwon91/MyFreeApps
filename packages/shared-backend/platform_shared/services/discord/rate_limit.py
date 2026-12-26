"""Reading a Discord 429 response without trusting it.

A 429 proves Discord refused the request, so a body or header we can't read
must never turn it into an unexpected error: every field falls back to a safe
value instead.
"""
from __future__ import annotations

import math
from typing import Any

import httpx

DEFAULT_RETRY_AFTER_S = 1.0
MAX_RETRY_AFTER_S = 3600.0


def _seconds(value: Any) -> float | None:
    """*value* as a positive finite number of seconds, or ``None``."""
    if isinstance(value, bool):
        return None
    try:
        seconds = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return seconds if math.isfinite(seconds) and seconds > 0 else None


def parse_rate_limit(resp: httpx.Response) -> tuple[float, bool, int | None, str]:
    """``(retry_after, is_global, discord_code, message)`` of a 429 *resp*.

    ``retry_after`` is the body's value, else the ``Retry-After`` header (an
    HTTP-date doesn't parse), else ``DEFAULT_RETRY_AFTER_S``; capped at
    ``MAX_RETRY_AFTER_S``.  A body that isn't a JSON object reads as empty.
    """
    try:
        parsed = resp.json()
    except ValueError:
        parsed = {}
    body: dict[str, Any] = parsed if isinstance(parsed, dict) else {}
    retry_after = DEFAULT_RETRY_AFTER_S
    for candidate in (body.get("retry_after"), resp.headers.get("Retry-After")):
        seconds = _seconds(candidate)
        if seconds is not None:
            retry_after = min(seconds, MAX_RETRY_AFTER_S)
            break
    code = body.get("code")
    return (
        retry_after,
        bool(body.get("global", False)),
        code if isinstance(code, int) and not isinstance(code, bool) else None,
        str(body.get("message", "")),
    )
