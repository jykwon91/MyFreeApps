"""The real SDK client and the scripted fake both satisfy the Protocol the tutor is typed against."""
from __future__ import annotations

import anthropic

from app.services.tutor.tutor_claude_client import TutorClaudeClient
from app.test_helpers.fake_claude import FakeClaude


def test_the_sdk_client_satisfies_the_protocol() -> None:
    # Assigning is the type-level check (mypy and pyright fail on it); isinstance checks the attribute at runtime.
    client: TutorClaudeClient = anthropic.AsyncAnthropic(api_key="not-a-real-key")
    assert isinstance(client, TutorClaudeClient)
    assert callable(client.messages.stream) and callable(client.messages.create)


def test_the_scripted_fake_satisfies_the_protocol() -> None:
    client: TutorClaudeClient = FakeClaude()
    assert isinstance(client, TutorClaudeClient)
