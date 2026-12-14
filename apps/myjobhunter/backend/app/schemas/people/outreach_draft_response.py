"""A drafted outreach message, already saved on the person."""
from __future__ import annotations

from pydantic import BaseModel


class OutreachDraftResponse(BaseModel):
    text: str
    # Counted in characters (code points), as the limits are.
    length: int
    # A cap for a connection note; the length aimed for in a follow-up.
    limit: int
