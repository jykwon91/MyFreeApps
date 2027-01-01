"""A scripted stand-in for ``anthropic.AsyncAnthropic``.

Tests patch ``get_client`` with one (tests/conftest.py ``fake_claude``), and the
full-stack browser tests boot the real backend serving one
(``APP_FAKE_CLAUDE=1``, see app/main.py), so neither makes a paid call. Nothing
here is installed unless that flag is on: ``app/main.py`` imports this module on every
boot (the file has no side effects) but only calls ``install_client`` when it is set.
"""
from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass, field
from types import SimpleNamespace
from typing import Any


def _usage(input_tokens: int, output_tokens: int) -> SimpleNamespace:
    return SimpleNamespace(
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        cache_read_input_tokens=0,
        cache_creation_input_tokens=0,
    )


def _message(text_value: str, usage: SimpleNamespace) -> SimpleNamespace:
    return SimpleNamespace(
        content=[SimpleNamespace(type="text", text=text_value)], usage=usage,
    )


@dataclass
class FakeClaude:
    """Stands in for ``anthropic.AsyncAnthropic`` in turn tests.

    ``reply_chunks`` stream as text deltas. ``reply_error`` raises either on
    stream open (``reply_error_after is None`` -- before any token, like a
    real 429/529) or after that many chunks (mid-stream failure).
    ``create_gate``, when set, holds the corrections and translation calls until
    it is set, like a slow Sonnet call. ``reply_gate``, when set, holds the
    reply stream before its first token, like a slow time-to-first-token.
    """

    reply_chunks: list[str] = field(default_factory=lambda: ["¡Hola! ", "¿Qué quieres tomar?"])
    reply_error: Exception | None = None
    reply_error_after: int | None = None
    corrections_json: str = '{"corrections": [], "retry_prompt": null, "goals_met_this_turn": []}'
    translation_text: str = "Hi! What would you like to drink?"
    reply_usage: SimpleNamespace = field(default_factory=lambda: _usage(100, 20))
    corrections_usage: SimpleNamespace = field(default_factory=lambda: _usage(200, 50))
    translation_usage: SimpleNamespace = field(default_factory=lambda: _usage(50, 10))
    stream_calls: list[dict[str, Any]] = field(default_factory=list)
    create_calls: list[dict[str, Any]] = field(default_factory=list)
    create_gate: asyncio.Event | None = None
    reply_gate: asyncio.Event | None = None

    @property
    def messages(self) -> "FakeClaude":
        return self

    @property
    def calls(self) -> int:
        return len(self.stream_calls) + len(self.create_calls)

    def stream(self, **kwargs: Any) -> "_FakeStream":
        self.stream_calls.append(kwargs)
        return _FakeStream(self)

    async def create(self, **kwargs: Any) -> SimpleNamespace:
        self.create_calls.append(kwargs)
        if self.create_gate is not None:
            await self.create_gate.wait()
        if "output_config" in kwargs:
            return _message(self.corrections_json, self.corrections_usage)
        return _message(self.translation_text, self.translation_usage)


class _FakeStream:
    def __init__(self, fake: FakeClaude) -> None:
        self._fake = fake

    async def __aenter__(self) -> "_FakeStream":
        if self._fake.reply_error is not None and self._fake.reply_error_after is None:
            raise self._fake.reply_error
        return self

    async def __aexit__(self, *exc: object) -> bool:
        return False

    @property
    def text_stream(self):
        async def _gen():
            if self._fake.reply_gate is not None:
                await self._fake.reply_gate.wait()
            for i, chunk in enumerate(self._fake.reply_chunks):
                if self._fake.reply_error is not None and self._fake.reply_error_after == i:
                    raise self._fake.reply_error
                yield chunk
        return _gen()

    async def get_final_message(self) -> SimpleNamespace:
        return SimpleNamespace(content=[], usage=self._fake.reply_usage)


E2E_REPLY_CHUNKS = ["¡Hola! ", "¿Qué quieres tomar?"]
E2E_CORRECTED_SPAN = "un café"
E2E_ERROR_SPAN = "un cafe"
E2E_CORRECTIONS_JSON = json.dumps(
    {
        "corrections": [
            {
                "error_span": E2E_ERROR_SPAN,
                "corrected_span": E2E_CORRECTED_SPAN,
                "full_corrected_sentence": "Hola, quiero un café.",
                "error_type": "lexical",
                "severity": "minor",
                "feedback_move": "recast",
                "explanation": "Small slip.",
            }
        ],
        "retry_prompt": None,
        "goals_met_this_turn": [0],
    }
)


def build_e2e_fake_claude() -> FakeClaude:
    """What the browser tests' backend serves: every turn gets the same greeting and one correction."""
    return FakeClaude(reply_chunks=list(E2E_REPLY_CHUNKS), corrections_json=E2E_CORRECTIONS_JSON)
