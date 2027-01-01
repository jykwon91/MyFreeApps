"""How to send one request to a route the probe drives."""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field

from pydantic import JsonValue


@dataclass(frozen=True)
class ProbeRequest:
    """The parts of a request a route needs to get as far as its rate limit.

    ``path`` replaces the route's own path (for one with ``{params}`` the probe can't
    fill); ``json`` is the body (``{}`` for a POST, PUT or PATCH when left None).
    """

    path: str | None = None
    json: JsonValue | None = None
    params: Mapping[str, str] = field(default_factory=dict)
    headers: Mapping[str, str] = field(default_factory=dict)
