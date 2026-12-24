"""What the anonymous-route walk found for one ``"METHOD /path"``."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class RouteVerdict:
    """``signed_in``: needs a signed-in user. ``limited``: charges a rate limiter.

    ``readable``: an API route the walk could read (not a ``Mount`` or plain Starlette route).
    """

    name: str
    signed_in: bool
    limited: bool
    readable: bool
