"""The opaque paging cursor: round trip, and refusal of anything we did not issue."""
from __future__ import annotations

import base64
import json
import uuid
from datetime import datetime, timezone

import pytest

from app.core.food_log_constants import MAX_CURSOR_LENGTH
from app.core.invalid_cursor_error import InvalidCursorError
from app.core.page_cursor import PageCursor

_MOMENT = datetime(2026, 12, 27, 18, 30, tzinfo=timezone.utc)


def _token(payload: object) -> str:
    return base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip("=")


def test_a_cursor_round_trips() -> None:
    cursor = PageCursor(moment=_MOMENT, id=uuid.uuid4())

    assert PageCursor.decode(cursor.encode()) == cursor
    assert "=" not in cursor.encode()


@pytest.mark.parametrize(
    "token",
    [
        "",
        "not base64!",
        _token({"m": "2026-12-27T18:30:00", "i": str(uuid.uuid4())}),
        _token({"m": "2026-12-27T18:30:00+00:00"}),
        _token({"m": "yesterday", "i": str(uuid.uuid4())}),
        _token({"m": "2026-12-27T18:30:00+00:00", "i": "nope"}),
        _token(["list"]),
        _token(None),
        "x" * (MAX_CURSOR_LENGTH + 1),
    ],
)
def test_anything_we_did_not_issue_is_refused(token: str) -> None:
    with pytest.raises(InvalidCursorError):
        PageCursor.decode(token)
