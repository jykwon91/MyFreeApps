"""A dependency that takes a request only as JSON, and from a browser only on the app's own origins.

A page on any site can post a body with no ``Content-Type``, ``text/plain``, or a
form with no CORS preflight: the browser sends it and only hides the answer.
A JSON body makes the browser ask first, and the app's CORS refuses other sites.
This holds that line on the route itself, whatever FastAPI's ``strict_content_type``
default is. A request with no ``Origin`` (a phone's fetch, a server) is not a browser
page and is let through.
"""
from __future__ import annotations

from collections.abc import Callable, Sequence

from fastapi import HTTPException, Request, status

from platform_shared.core.json_content_type import is_json_content_type

_NOT_JSON_DETAIL = "Send the body as application/json"
_FOREIGN_ORIGIN_DETAIL = "Origin not allowed"
# CORSMiddleware reads this entry as "every origin"; so does the guard, so the two never disagree.
_ANY_ORIGIN = "*"


def json_from_allowed_origin(allowed_origins: Sequence[str]) -> Callable[[Request], None]:
    """Build the dependency.

    Args:
        allowed_origins: The app's ``settings.cors_origins``, the origins its CORS allows.

    The dependency raises 415 for a body FastAPI wouldn't read as JSON (a charset
    parameter is fine) and 403 for an ``Origin`` header outside ``allowed_origins``.
    """
    allowed = frozenset(allowed_origins)
    any_origin = _ANY_ORIGIN in allowed

    def guard(request: Request) -> None:
        if not is_json_content_type(request.headers.get("content-type"), strict=True):
            raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail=_NOT_JSON_DETAIL)
        origin = request.headers.get("origin")
        if origin is not None and not any_origin and origin not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=_FOREIGN_ORIGIN_DETAIL)

    return guard


__all__ = ["json_from_allowed_origin"]
