"""Read a whole ASGI request body, up to a cap, before anything parses it."""
from __future__ import annotations

from starlette.types import Message, Receive

from platform_shared.core.client_disconnected_early import ClientDisconnectedEarly
from platform_shared.core.request_body_too_large import RequestBodyTooLarge


async def read_request_body(receive: Receive, *, max_bytes: int) -> bytes:
    """The request body, joined.

    FastAPI reads and parses a JSON body before a route's dependencies run, so a
    check in the route comes after the whole body is in memory. Reading it
    here first lets a middleware refuse or rewrite it. Pair with
    ``replayed_receive`` to hand the (possibly rewritten) body on.

    Raises:
        RequestBodyTooLarge: more than ``max_bytes`` arrived; nothing past that was read.
        ClientDisconnectedEarly: the client went away first; hand its ``messages`` on.
    """
    messages: list[Message] = []
    received = 0
    while True:
        message = await receive()
        messages.append(message)
        if message["type"] != "http.request":
            raise ClientDisconnectedEarly(messages)
        received += len(message.get("body", b""))
        if received > max_bytes:
            raise RequestBodyTooLarge
        if not message.get("more_body", False):
            return b"".join(message.get("body", b"") for message in messages)


__all__ = ["read_request_body"]
