"""Keep the HTTP client libraries from logging request URLs.

httpx logs ``HTTP Request: GET <full url>`` at INFO: the URL's path (a calendar
feed's secret), its query (a job search's terms) and its fragment. The line is
a log record, so it goes to the log files and, as a breadcrumb, to every Sentry
event after it. Raising these loggers (and ``httpx2``'s, a library that logs the same line under its own name) to WARNING stops the line being produced
while real transport problems still surface. ``init_sentry`` does it for every
app; an app whose logs run before Sentry starts calls it at import.
"""

from __future__ import annotations

import logging

_HTTP_CLIENT_LOGGERS = ("httpx", "httpx2", "httpcore")


def quiet_http_client_loggers() -> None:
    for name in _HTTP_CLIENT_LOGGERS:
        logging.getLogger(name).setLevel(logging.WARNING)
