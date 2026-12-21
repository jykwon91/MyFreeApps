"""Shared test helper: an httpx client served by a mock transport."""
from __future__ import annotations

from collections.abc import Callable

import httpx

# Capture the original class before any test patches ``httpx.AsyncClient``;
# otherwise the patched factory would call itself.
_ORIGINAL_ASYNC_CLIENT = httpx.AsyncClient


def client_with_handler(handler: Callable[[httpx.Request], httpx.Response]) -> httpx.AsyncClient:
    return _ORIGINAL_ASYNC_CLIENT(transport=httpx.MockTransport(handler), timeout=30.0)
