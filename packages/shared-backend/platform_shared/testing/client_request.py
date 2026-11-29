"""A real ``Request`` from a given client address, for tests of per-client limits."""
from __future__ import annotations

from fastapi import Request
from fastapi.datastructures import Headers


def client_request(
    *,
    forwarded_for: str | None = None,
    client_host: str | None = "198.51.100.1",
    path: str = "/",
) -> Request:
    """A POST to ``path`` from ``client_host``, behind a proxy sending ``forwarded_for``.

    ``forwarded_for`` is the ``X-Forwarded-For`` value Caddy sets (None: no header);
    ``client_host`` is the socket peer (None: no client at all).
    """
    headers = {"x-forwarded-for": forwarded_for} if forwarded_for is not None else {}
    scope: dict[str, object] = {
        "type": "http",
        "method": "POST",
        "path": path,
        "headers": Headers(headers).raw,
        "query_string": b"",
        "client": (client_host, 50000) if client_host is not None else None,
    }
    return Request(scope)


__all__ = ["client_request"]
