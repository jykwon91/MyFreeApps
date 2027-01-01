"""Text the database can never store is a 422, not a 500 the phone's outbox would retry forever.

Notes and list descriptions keep tab, newline and carriage return; a list name is one line and keeps none.
Every other C0 control, DEL and every C1 control is refused in all three.
"""
from __future__ import annotations

import pytest
from httpx import AsyncClient
from quick_list_support import CAPTURED_AT, SignedIn, capture

from app.core.quick_list_constants import ENTRY_TEXT_MAX_LENGTH

_CLIENT_ID = "00000000-0000-4000-8000-0000000000aa"
_LINE_BREAKS_AND_TAB = {0x09, 0x0A, 0x0D}
_CONTROLS = [*range(0x20), 0x7F, *range(0x80, 0xA0)]
_REJECTED_EVERYWHERE = [chr(code) for code in _CONTROLS if code not in _LINE_BREAKS_AND_TAB]
_ALLOWED_IN_MULTILINE = [chr(code) for code in sorted(_LINE_BREAKS_AND_TAB)]


def _ids(characters: list[str]) -> list[str]:
    return [f"U+{ord(character):04X}" for character in characters]


@pytest.mark.parametrize("control", _REJECTED_EVERYWHERE, ids=_ids(_REJECTED_EVERYWHERE))
async def test_capture_and_edit_reject_control_characters(http: AsyncClient, owner: SignedIn, control: str) -> None:
    text = f"a{control}b"
    created = await http.post(
        "/entries", json={"text": text, "client_id": _CLIENT_ID, "captured_at": CAPTURED_AT}, headers=owner.headers,
    )
    assert created.status_code == 422
    assert "control character" in created.text
    entry = await capture(http, owner, "fine to start")
    edited = await http.patch(f"/entries/{entry['id']}", json={"text": text}, headers=owner.headers)
    assert edited.status_code == 422
    assert "control character" in edited.text


@pytest.mark.parametrize("control", _REJECTED_EVERYWHERE, ids=_ids(_REJECTED_EVERYWHERE))
async def test_a_list_description_rejects_control_characters(http: AsyncClient, owner: SignedIn, control: str) -> None:
    created = await http.post("/lists", json={"name": "Gifts", "description": f"a{control}b"}, headers=owner.headers)
    assert created.status_code == 422
    assert "control character" in created.text
    ok = await http.post("/lists", json={"name": "Gifts"}, headers=owner.headers)
    assert ok.status_code == 201
    edited = await http.patch(f"/lists/{ok.json()['id']}", json={"description": f"a{control}b"}, headers=owner.headers)
    assert edited.status_code == 422
    assert "control character" in edited.text


@pytest.mark.parametrize("control", [*_REJECTED_EVERYWHERE, *_ALLOWED_IN_MULTILINE], ids=_ids([*_REJECTED_EVERYWHERE, *_ALLOWED_IN_MULTILINE]))
async def test_a_list_name_rejects_every_control_character(http: AsyncClient, owner: SignedIn, control: str) -> None:
    created = await http.post("/lists", json={"name": f"a{control}b"}, headers=owner.headers)
    assert created.status_code == 422
    assert "control character" in created.text
    ok = await http.post("/lists", json={"name": "Gifts"}, headers=owner.headers)
    edited = await http.patch(f"/lists/{ok.json()['id']}", json={"name": f"a{control}b"}, headers=owner.headers)
    assert edited.status_code == 422
    assert "control character" in edited.text
    unchanged = await http.get("/lists", headers=owner.headers)
    assert "Gifts" in [row["name"] for row in unchanged.json()]


async def test_a_rejected_list_is_not_stored(http: AsyncClient, owner: SignedIn) -> None:
    before = await http.get("/lists", headers=owner.headers)
    await http.post("/lists", json={"name": "bad\u0000name"}, headers=owner.headers)
    after = await http.get("/lists", headers=owner.headers)
    assert [row["name"] for row in after.json()] == [row["name"] for row in before.json()]


async def test_newline_carriage_return_and_tab_are_kept_in_a_note_and_a_description(http: AsyncClient, owner: SignedIn) -> None:
    text = "line one\nline two\r\n\tindented"
    entry = await capture(http, owner, text)
    assert entry["text"] == text
    edited = await http.patch(f"/entries/{entry['id']}", json={"text": "a\tb\nc"}, headers=owner.headers)
    assert edited.status_code == 200
    assert edited.json()["text"] == "a\tb\nc"
    created = await http.post("/lists", json={"name": "Gifts", "description": text}, headers=owner.headers)
    assert created.status_code == 201
    assert created.json()["description"] == text
    changed = await http.patch(f"/lists/{created.json()['id']}", json={"description": "x\ty\nz"}, headers=owner.headers)
    assert changed.status_code == 200
    assert changed.json()["description"] == "x\ty\nz"


async def test_ordinary_unicode_is_still_a_valid_name_and_description(http: AsyncClient, owner: SignedIn) -> None:
    created = await http.post("/lists", json={"name": "Café 🎁 日本", "description": "naïve — “quotes”"}, headers=owner.headers)
    assert created.status_code == 201
    assert created.json()["name"] == "Café 🎁 日本"


async def test_the_length_limit_is_unchanged(http: AsyncClient, owner: SignedIn) -> None:
    assert ENTRY_TEXT_MAX_LENGTH == 10_000
    entry = await capture(http, owner, "x" * ENTRY_TEXT_MAX_LENGTH)
    assert len(entry["text"]) == ENTRY_TEXT_MAX_LENGTH
    too_long = await http.patch(
        f"/entries/{entry['id']}", json={"text": "x" * (ENTRY_TEXT_MAX_LENGTH + 1)}, headers=owner.headers,
    )
    assert too_long.status_code == 422
