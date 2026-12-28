"""Helpers for the capture-domain tests (fixtures live in conftest.py)."""
from __future__ import annotations

import asyncio
import json
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field

import httpx2
from httpx import AsyncClient
from sqlalchemy import select

from app.core.categorizer_constants import CATEGORIZER_MODEL
from app.db.session import unit_of_work
from app.models.quick_list.entry import Entry
from app.models.quick_list.quick_list import QuickList
from app.models.user.user import User

PASSWORD = "operator-password-12345"
CAPTURED_AT = "2026-12-27T10:00:00Z"


@dataclass
class SignedIn:
    user: User
    headers: dict[str, str]


@dataclass
class FakeClaude:
    """Answers Anthropic's Messages API over a mocked HTTP transport.

    ``reply`` builds each response from the parsed request body; the default sends
    an empty object (an unusable reply). ``requests`` holds every body sent.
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
            return message_response("{}")
        return self.reply(body)

    def system_prompt(self, index: int = -1) -> str:
        system = self.requests[index]["system"]
        assert isinstance(system, list)
        return str(system[0]["text"])

    def note(self, index: int = -1) -> str:
        return note_of(self.requests[index])


def note_of(body: dict[str, object]) -> str:
    """The user message (the note) of one Messages API request body."""
    messages = body["messages"]
    assert isinstance(messages, list)
    return str(messages[0]["content"])


def message_response(reply_text: str) -> httpx2.Response:
    return httpx2.Response(
        200,
        json={
            "id": "msg_test",
            "type": "message",
            "role": "assistant",
            "model": CATEGORIZER_MODEL,
            "content": [{"type": "text", "text": reply_text}],
            "stop_reason": "end_turn",
            "stop_sequence": None,
            "usage": {"input_tokens": 50, "output_tokens": 20},
        },
    )


def choose(list_id: uuid.UUID, confidence: float, consume_tag: str | None = None) -> httpx2.Response:
    return message_response(
        json.dumps({"list_id": str(list_id), "confidence": confidence, "consume_tag": consume_tag})
    )


def api_error(status: int, error_type: str) -> httpx2.Response:
    return httpx2.Response(
        status, json={"type": "error", "error": {"type": error_type, "message": "test failure"}},
    )


async def list_named(user_id: uuid.UUID, name: str) -> QuickList:
    async with unit_of_work() as db:
        result = await db.execute(select(QuickList).where(QuickList.user_id == user_id, QuickList.name == name))
        return result.scalar_one()


async def load_entry(entry_id: uuid.UUID | str) -> Entry:
    async with unit_of_work() as db:
        result = await db.execute(select(Entry).where(Entry.id == uuid.UUID(str(entry_id))))
        return result.scalar_one()


async def capture(
    http: AsyncClient,
    who: SignedIn,
    note: str,
    *,
    client_id: uuid.UUID | None = None,
    captured_at: str = CAPTURED_AT,
) -> dict[str, object]:
    response = await http.post(
        "/entries",
        json={"text": note, "client_id": str(client_id or uuid.uuid4()), "captured_at": captured_at},
        headers=who.headers,
    )
    assert response.status_code in (200, 201), response.text
    return response.json()
