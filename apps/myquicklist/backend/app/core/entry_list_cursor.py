"""Where the next page of ``GET /entries`` starts: the sort key of the last entry a page held.

Entries are ordered ``captured_at DESC, id DESC``, so the next page is every entry
sorting strictly after ``(captured_at, id)``. Paging by that key instead of by an
offset means an entry captured or deleted between page loads never shifts the ones
behind it. Mirrors MyRecipes' ``RecipeListCursor``.

On the wire the cursor is opaque: base64url JSON with no padding. It is not signed;
a hand-made cursor only moves where the page starts, and the user filter still applies.
"""
from __future__ import annotations

import base64
import json
import uuid
from dataclasses import dataclass
from datetime import datetime

from app.core.invalid_entry_cursor_error import InvalidEntryCursorError
from app.core.quick_list_constants import MAX_ENTRY_CURSOR_LENGTH

_CAPTURED_AT_KEY = "c"
_ID_KEY = "i"
_INVALID_CURSOR = "Invalid cursor"


@dataclass(frozen=True)
class EntryListCursor:
    captured_at: datetime
    id: uuid.UUID

    def encode(self) -> str:
        payload = json.dumps(
            {_CAPTURED_AT_KEY: self.captured_at.isoformat(), _ID_KEY: str(self.id)},
            separators=(",", ":"),
        )
        return base64.urlsafe_b64encode(payload.encode()).decode().rstrip("=")

    @classmethod
    def decode(cls, token: str) -> EntryListCursor:
        """Parse a cursor from ``encode``; anything else raises ``InvalidEntryCursorError``."""
        if len(token) > MAX_ENTRY_CURSOR_LENGTH:
            raise InvalidEntryCursorError(_INVALID_CURSOR)
        try:
            raw = base64.urlsafe_b64decode(token + "=" * (-len(token) % 4))
            payload = json.loads(raw)
            captured_at = datetime.fromisoformat(payload[_CAPTURED_AT_KEY])
            entry_id = uuid.UUID(payload[_ID_KEY])
        except (ValueError, KeyError, TypeError, AttributeError) as exc:
            raise InvalidEntryCursorError(_INVALID_CURSOR) from exc
        if captured_at.tzinfo is None:
            raise InvalidEntryCursorError(_INVALID_CURSOR)
        return cls(captured_at=captured_at, id=entry_id)
