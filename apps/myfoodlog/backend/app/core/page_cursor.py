"""Where the next page of a newest-first list starts: the sort key of the last row a page held.

Rows are ordered ``(moment DESC, id DESC)``, so the next page is every row sorting strictly after
``(moment, id)``. Paging by that key instead of an offset means a row added or deleted between page loads
never shifts the ones behind it. On the wire the cursor is opaque base64url JSON with no padding; it is not
signed (a hand-made cursor only moves where the page starts, and the user filter still applies).
"""
from __future__ import annotations

import base64
import json
import uuid
from dataclasses import dataclass
from datetime import datetime

from app.core.food_log_constants import MAX_CURSOR_LENGTH
from app.core.invalid_cursor_error import InvalidCursorError

_MOMENT_KEY = "m"
_ID_KEY = "i"
_INVALID_CURSOR = "Invalid cursor"


@dataclass(frozen=True)
class PageCursor:
    moment: datetime
    id: uuid.UUID

    def encode(self) -> str:
        payload = json.dumps(
            {_MOMENT_KEY: self.moment.isoformat(), _ID_KEY: str(self.id)}, separators=(",", ":"),
        )
        return base64.urlsafe_b64encode(payload.encode()).decode().rstrip("=")

    @classmethod
    def decode(cls, token: str) -> PageCursor:
        """Parse a cursor from ``encode``; anything else raises ``InvalidCursorError``."""
        if len(token) > MAX_CURSOR_LENGTH:
            raise InvalidCursorError(_INVALID_CURSOR)
        try:
            raw = base64.urlsafe_b64decode(token + "=" * (-len(token) % 4))
            payload = json.loads(raw)
            moment = datetime.fromisoformat(payload[_MOMENT_KEY])
            row_id = uuid.UUID(payload[_ID_KEY])
        except (ValueError, KeyError, TypeError, AttributeError) as exc:
            raise InvalidCursorError(_INVALID_CURSOR) from exc
        if moment.tzinfo is None:
            raise InvalidCursorError(_INVALID_CURSOR)
        return cls(moment=moment, id=row_id)
