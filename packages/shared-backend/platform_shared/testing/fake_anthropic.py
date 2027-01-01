"""A fake Anthropic Messages API for tests: the real SDK and ``ExtractionService``, a mocked HTTP transport.

Only the transport is faked, so the SDK still binds each call's keyword arguments, builds the request body,
classifies error statuses and parses the reply exactly as in production. An app's fixture calls
``use_fake_anthropic`` and then points its own ``ExtractionService`` at it.
"""
from __future__ import annotations

import asyncio
import functools
import json
from collections.abc import Callable
from dataclasses import dataclass, field

import anthropic
import httpx2
import pytest

DEFAULT_MODEL = "claude-test-model"


def message_response(reply_text: str, *, model: str = DEFAULT_MODEL, stop_reason: str = "end_turn") -> httpx2.Response:
    """A 200 Messages API response whose one text block is ``reply_text`` (50 input and 20 output tokens)."""
    return httpx2.Response(
        200,
        json={
            "id": "msg_test",
            "type": "message",
            "role": "assistant",
            "model": model,
            "content": [{"type": "text", "text": reply_text}],
            "stop_reason": stop_reason,
            "stop_sequence": None,
            "usage": {"input_tokens": 50, "output_tokens": 20},
        },
    )


def api_error(status: int, error_type: str) -> httpx2.Response:
    """An Anthropic error response: ``error.type`` is the documented code the app logs and routes on."""
    return httpx2.Response(status, json={"type": "error", "error": {"type": error_type, "message": "test failure"}})


def user_text_of(body: dict[str, object]) -> str:
    """The user message of one Messages API request body."""
    messages = body["messages"]
    assert isinstance(messages, list)
    return str(messages[0]["content"])


@dataclass
class FakeAnthropic:
    """Answers Anthropic's Messages API over a mocked HTTP transport.

    ``reply`` builds each response from the parsed request body; the default sends an empty object (an
    unusable reply). A reply function may raise an ``httpx2`` error to fake a transport failure.
    ``requests`` holds every body sent.
    """

    reply: Callable[[dict[str, object]], httpx2.Response] | None = None
    requests: list[dict[str, object]] = field(default_factory=list)
    # Set ``gate`` to hold every call until the test sets it; ``called`` is set as a call arrives.
    gate: asyncio.Event | None = None
    called: asyncio.Event = field(default_factory=asyncio.Event)
    # Calls being answered right now, the most there ever were, and an event set when
    # ``in_flight`` first reaches ``signal_at``.
    in_flight: int = 0
    peak_in_flight: int = 0
    signal_at: int = 0
    reached: asyncio.Event = field(default_factory=asyncio.Event)
    model: str = DEFAULT_MODEL

    async def handle(self, request: httpx2.Request) -> httpx2.Response:
        body = json.loads(request.content)
        self.requests.append(body)
        self.called.set()
        self.in_flight += 1
        self.peak_in_flight = max(self.peak_in_flight, self.in_flight)
        if self.signal_at and self.in_flight >= self.signal_at:
            self.reached.set()
        try:
            if self.gate is not None:
                await self.gate.wait()
        finally:
            self.in_flight -= 1
        if self.reply is None:
            return message_response("{}", model=self.model)
        return self.reply(body)

    def system_prompt(self, index: int = -1) -> str:
        system = self.requests[index]["system"]
        assert isinstance(system, list)
        return str(system[0]["text"])

    def user_text(self, index: int = -1) -> str:
        return user_text_of(self.requests[index])


def use_fake_anthropic(monkeypatch: pytest.MonkeyPatch, fake: FakeAnthropic) -> None:
    """Every ``anthropic.AsyncAnthropic`` made from now on talks to ``fake``.

    A service that cached a client before this call keeps the real one: build the app's
    ``ExtractionService`` after it (a client is made on its first call).
    """
    real_client = anthropic.AsyncAnthropic
    mocked_http = httpx2.AsyncClient(transport=httpx2.MockTransport(fake.handle))
    monkeypatch.setattr(anthropic, "AsyncAnthropic", functools.partial(real_client, http_client=mocked_http))
