"""Tuning for :mod:`platform_shared.core.json_body_surrogate_middleware`."""
from __future__ import annotations

from typing import Final

# The most JSON body the middleware buffers: the edge's default cap on a request
# (``DEFAULT_REQUEST_BODY_MAX_SIZE`` in platform_shared.infra.render, Caddy's decimal MB).
# FastAPI reads a whole JSON body into memory anyway, so this bounds nothing new.
JSON_BODY_MAX_BYTES: Final = 30 * 1000 * 1000

# What JSON carries a lone surrogate as, and its replacement (U+FFFD). Same length,
# so the Content-Length of a rewritten body stays true.
ESCAPED_REPLACEMENT: Final = rb"\ufffd"
RAW_REPLACEMENT: Final = "�".encode("utf-8")
