"""Errors the Discord REST client raises."""
from __future__ import annotations


class DiscordApiError(Exception):
    """Raised when the Discord REST API returns a 4xx/5xx response.

    Per rules/check-third-party-error-codes.md, structured error fields are
    captured and logged so callers can route on specific ``code`` values.

    Attributes:
        status:  HTTP status code (e.g. 403, 404).
        code:    Discord application-level error code (int), or ``None`` if the
                 response body is unparseable.
        message: Human-readable error description from Discord.
    """

    def __init__(self, status: int, code: int | None, message: str) -> None:
        super().__init__(f"Discord API error {status}: code={code} message={message!r}")
        self.status = status
        self.code = code
        self.message = message


class DiscordRateLimitedError(DiscordApiError):
    """A 429 the caller's rate-limit wait budget rules out.

    Raised only by a client built with ``max_rate_limit_wait_s``: when the
    ``retry_after`` doesn't fit the budget (*before* the wait), or when the last
    attempt is still refused (nothing is left to retry).  The 429 proves Discord
    refused the request, so no request is in flight and nothing was delivered.  A caller that bounds the whole call with
    a timeout can therefore tell this apart from a ``TimeoutError`` (a request
    that may have reached Discord).  A subclass of :class:`DiscordApiError`
    (``status`` 429), so existing ``except DiscordApiError`` handlers still work.

    Attributes:
        retry_after: The wait Discord asked for, in seconds (not capped).
        is_global:   Whether Discord reports a global rate limit.
    """

    def __init__(self, code: int | None, message: str, *, retry_after: float, is_global: bool) -> None:
        super().__init__(429, code, message)
        self.retry_after = retry_after
        self.is_global = is_global
