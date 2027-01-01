from __future__ import annotations

from typing import Any, Protocol


class ClaudeMessages(Protocol):
    """The two calls the tutor makes on ``client.messages``: a streamed reply and a one-shot completion."""

    def stream(self, *args: Any, **kwargs: Any) -> Any: ...

    async def create(self, *args: Any, **kwargs: Any) -> Any: ...
