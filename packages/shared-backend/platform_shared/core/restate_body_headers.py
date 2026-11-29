"""Make a request's ``Content-Length`` and ``charset`` true after its body was re-encoded."""
from __future__ import annotations

import re

from starlette.types import Scope

_CHARSET_PARAM = re.compile(rb"(charset\s*=\s*)\"?[^;\"]*\"?", re.IGNORECASE)


def restate_body_headers(scope: Scope, *, length: int) -> None:
    """Rewrite, in place, the header values a body re-encoded as UTF-8 made untrue.

    ``scope`` is mutated and never copied: Starlette's router writes the matched
    route and path params into the scope it is given, and outer middleware (the
    request log) reads them back from the scope they handed down.
    """
    restated = [
        (name, str(length).encode("latin-1"))
        if name == b"content-length"
        else (name, _CHARSET_PARAM.sub(rb"\1utf-8", value))
        if name == b"content-type"
        else (name, value)
        for name, value in scope["headers"]
    ]
    if isinstance(scope["headers"], list):
        scope["headers"][:] = restated
    else:
        scope["headers"] = restated


__all__ = ["restate_body_headers"]
