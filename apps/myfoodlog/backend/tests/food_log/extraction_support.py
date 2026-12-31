"""A fake Anthropic Messages API for the dish-extraction tests: the real SDK and shared service, a mocked transport."""
from __future__ import annotations

import json
from collections.abc import Callable
from dataclasses import dataclass, field

import httpx2

from app.core.extraction_constants import EXTRACTION_MODEL


@dataclass
class FakeClaude:
    """Answers each Messages API call with ``reply(parsed request body)``; ``requests`` holds every body sent."""

    reply: Callable[[dict[str, object]], httpx2.Response] = field(default=lambda _body: message_response("{}"))
    requests: list[dict[str, object]] = field(default_factory=list)

    async def handle(self, request: httpx2.Request) -> httpx2.Response:
        body = json.loads(request.content)
        self.requests.append(body)
        return self.reply(body)

    def system_prompt(self, index: int = -1) -> str:
        system = self.requests[index]["system"]
        assert isinstance(system, list)
        return str(system[0]["text"])

    def user_text(self, index: int = -1) -> str:
        messages = self.requests[index]["messages"]
        assert isinstance(messages, list)
        return str(messages[0]["content"])


def message_response(reply_text: str, *, stop_reason: str = "end_turn") -> httpx2.Response:
    return httpx2.Response(
        200,
        json={
            "id": "msg_test",
            "type": "message",
            "role": "assistant",
            "model": EXTRACTION_MODEL,
            "content": [{"type": "text", "text": reply_text}],
            "stop_reason": stop_reason,
            "stop_sequence": None,
            "usage": {"input_tokens": 50, "output_tokens": 20},
        },
    )


def reply_with(payload: object) -> Callable[[dict[str, object]], httpx2.Response]:
    return lambda _body: message_response(json.dumps(payload))


def api_error(status: int, error_type: str) -> httpx2.Response:
    return httpx2.Response(status, json={"type": "error", "error": {"type": error_type, "message": "test failure"}})


TACO_REPLY: dict[str, object] = {
    "dishes": [
        {"name": "Al pastor tacos", "reaction": "loved", "order_again": True},
        {"name": "Horchata", "reaction": "fine", "order_again": None},
        {"name": "Flan", "reaction": None, "order_again": False},
    ],
    "would_return": "loved",
    "notes": "Fast service, loud room.",
}
