"""A ``receive`` that hands an app messages that were already read."""
from __future__ import annotations

from starlette.types import Message, Receive


def replayed_receive(messages: list[Message], receive: Receive) -> Receive:
    """A ``receive`` that gives ``messages`` first, then whatever the server sends (a later disconnect)."""
    pending = list(messages)

    async def replayed() -> Message:
        return pending.pop(0) if pending else await receive()

    return replayed


__all__ = ["replayed_receive"]
