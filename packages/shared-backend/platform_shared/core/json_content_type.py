"""Which request bodies FastAPI parses as JSON."""
from __future__ import annotations

from email.message import Message


def is_json_content_type(content_type: str | None, *, strict: bool) -> bool:
    """Whether FastAPI parses a body with this ``Content-Type`` as JSON.

    ``application/json`` and ``application/*+json`` are. A request with no
    ``Content-Type`` is only when FastAPI's ``strict_content_type`` is off
    (it is on by default). The check is FastAPI's own (``fastapi/routing.py``).
    """
    if not content_type:
        return not strict
    message = Message()
    message["content-type"] = content_type
    if message.get_content_maintype() != "application":
        return False
    subtype = message.get_content_subtype()
    return subtype == "json" or subtype.endswith("+json")


__all__ = ["is_json_content_type"]
