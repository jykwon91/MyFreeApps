from __future__ import annotations

from typing import Protocol

from app.services.tutor.claude_messages import ClaudeMessages


class TutorClaudeClient(Protocol):
    """What the tutor needs from a Claude client: ``anthropic.AsyncAnthropic`` serves it, and so does the scripted fake."""

    @property
    def messages(self) -> ClaudeMessages: ...
