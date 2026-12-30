"""Keep the HTTP client libraries from logging request URLs.

httpx logs ``HTTP Request: GET <full url>`` at INFO, and the JSearch URL
carries the user's search query. Raising these loggers to WARNING keeps
URLs (and any query-string values) out of the logs while still surfacing
real transport problems.
"""
from __future__ import annotations

import logging

_HTTP_CLIENT_LOGGERS = ("httpx", "httpcore")


def quiet_http_client_loggers() -> None:
    for name in _HTTP_CLIENT_LOGGERS:
        logging.getLogger(name).setLevel(logging.WARNING)
