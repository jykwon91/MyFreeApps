"""Canned replies for the dish-extraction tests (the fake Anthropic API itself is platform_shared.testing)."""
from __future__ import annotations

import json
from collections.abc import Callable

import httpx2
from platform_shared.testing.fake_anthropic import message_response

from app.core.extraction_constants import EXTRACTION_MODEL


def reply_with(payload: object) -> Callable[[dict[str, object]], httpx2.Response]:
    return lambda _body: message_response(json.dumps(payload), model=EXTRACTION_MODEL)


TACO_REPLY: dict[str, object] = {
    "dishes": [
        {"name": "Al pastor tacos", "reaction": "loved", "order_again": True},
        {"name": "Horchata", "reaction": "fine", "order_again": None},
        {"name": "Flan", "reaction": None, "order_again": False},
    ],
    "would_return": "loved",
    "notes": "Fast service, loud room.",
}
