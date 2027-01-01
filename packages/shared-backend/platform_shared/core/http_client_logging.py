"""Keep the HTTP client libraries from logging request URLs.

httpx logs ``HTTP Request: GET <full url>`` at INFO: the URL's path (a calendar
feed's secret), its query (a job search's terms) and its fragment. The line is
a log record, so it goes to the log files and, as a breadcrumb, to every Sentry
event after it. Raising these loggers to WARNING stops the line being produced
while real transport problems still surface. ``init_sentry`` does it for every
app; an app whose logs run before Sentry starts calls it at import.
"""

from __future__ import annotations

import logging

# ``httpx2`` and ``httpcore2`` log the same lines under their own names; a library
# can use either pair in place of httpx.
HTTP_CLIENT_LOGGER_NAMES = ("httpx", "httpx2", "httpcore", "httpcore2")


def quiet_http_client_loggers() -> None:
    for name in HTTP_CLIENT_LOGGER_NAMES:
        logging.getLogger(name).setLevel(logging.WARNING)


def quiet_anthropic_logger() -> None:
    """Keep the Anthropic SDK from logging request bodies.

    The SDK logs each request's options, which hold the system prompt and the whole user message (an invoice, a
    resume, a spoken review), at DEBUG. The logger stays at WARNING whatever LOG_LEVEL says. ``ExtractionService``
    and ``ResearchService`` call this when they build their client, so every app that calls Claude through them has it.
    """
    logging.getLogger("anthropic").setLevel(logging.WARNING)
