"""Helpers for the capture-domain tests (fixtures live in conftest.py)."""
from __future__ import annotations

import json
import uuid
from dataclasses import dataclass

import httpx2
from httpx import AsyncClient
from platform_shared.testing.fake_anthropic import message_response
from sqlalchemy import select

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


def choose(list_id: uuid.UUID, confidence: float, consume_tag: str | None = None) -> httpx2.Response:
    return message_response(
        json.dumps({"list_id": str(list_id), "confidence": confidence, "consume_tag": consume_tag})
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
