"""The client went away before the whole request body arrived."""
from __future__ import annotations

from starlette.types import Message


class ClientDisconnectedEarly(Exception):
    """Carries what the server sent (the body chunks, then the disconnect) so the app can be shown the same."""

    def __init__(self, messages: list[Message]) -> None:
        super().__init__("client disconnected before the request body was complete")
        self.messages = messages
