"""Note text the database can never store is a 422, not a 500 the phone's outbox would retry forever."""
from __future__ import annotations

import pytest
from httpx import AsyncClient
from quick_list_support import CAPTURED_AT, SignedIn, capture

from app.core.quick_list_constants import ENTRY_TEXT_MAX_LENGTH

_CLIENT_ID = "00000000-0000-4000-8000-0000000000aa"
_REJECTED = [
    "a\u0000b",
    "\u0000",
    "bell\u0007",
    "esc\u001bape",
    "vertical\u000btab",
    "form\u000cfeed",
    "unit\u001fseparator",
]


@pytest.mark.parametrize("text", _REJECTED)
async def test_capture_rejects_control_characters(http: AsyncClient, owner: SignedIn, text: str) -> None:
    response = await http.post(
        "/entries", json={"text": text, "client_id": _CLIENT_ID, "captured_at": CAPTURED_AT}, headers=owner.headers,
    )
    assert response.status_code == 422
    assert "control character" in response.text


@pytest.mark.parametrize("text", _REJECTED)
async def test_edit_rejects_control_characters(http: AsyncClient, owner: SignedIn, text: str) -> None:
    entry = await capture(http, owner, "fine to start")
    response = await http.patch(f"/entries/{entry['id']}", json={"text": text}, headers=owner.headers)
    assert response.status_code == 422
    assert "control character" in response.text


async def test_newline_carriage_return_and_tab_are_kept(http: AsyncClient, owner: SignedIn) -> None:
    text = "line one\nline two\r\n\tindented"
    entry = await capture(http, owner, text)
    assert entry["text"] == text
    edited = await http.patch(f"/entries/{entry['id']}", json={"text": "a\tb\nc"}, headers=owner.headers)
    assert edited.status_code == 200
    assert edited.json()["text"] == "a\tb\nc"


async def test_the_length_limit_is_unchanged(http: AsyncClient, owner: SignedIn) -> None:
    assert ENTRY_TEXT_MAX_LENGTH == 10_000
    entry = await capture(http, owner, "x" * ENTRY_TEXT_MAX_LENGTH)
    assert len(entry["text"]) == ENTRY_TEXT_MAX_LENGTH
    too_long = await http.patch(
        f"/entries/{entry['id']}", json={"text": "x" * (ENTRY_TEXT_MAX_LENGTH + 1)}, headers=owner.headers,
    )
    assert too_long.status_code == 422
