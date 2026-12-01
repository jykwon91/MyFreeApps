"""Whether a string is an origin exactly as a browser writes it in its ``Origin`` header."""
from __future__ import annotations

from urllib.parse import urlsplit

# A browser leaves a scheme's default port out of the Origin it sends.
_DEFAULT_PORTS: dict[str, int] = {"http": 80, "https": 443}


def is_bare_origin(value: str) -> bool:
    """``http`` or ``https``, ``://``, a lowercase host and a non-default port if any; nothing after.

    No path (not even a trailing ``/``), query, fragment or user info. Anything else
    can never equal a browser's ``Origin``, so an allowlist entry like it allows no one.
    """
    if value != value.lower():
        return False
    parts = urlsplit(value)
    if parts.scheme not in _DEFAULT_PORTS or not parts.hostname:
        return False
    try:
        port = parts.port
    except ValueError:
        return False
    host = f"[{parts.hostname}]" if ":" in parts.hostname else parts.hostname
    if port is None:
        authority = host
    elif port == _DEFAULT_PORTS[parts.scheme]:
        return False
    else:
        authority = f"{host}:{port}"
    return value == f"{parts.scheme}://{authority}"


__all__ = ["is_bare_origin"]
