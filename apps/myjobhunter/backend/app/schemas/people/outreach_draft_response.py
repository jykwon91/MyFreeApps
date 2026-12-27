"""A drafted outreach message, already saved on the person."""
from __future__ import annotations

from pydantic import BaseModel

from app.schemas.people.person_response import PersonResponse


class OutreachDraftResponse(BaseModel):
    text: str
    # Counted in characters (code points), as the limits are.
    length: int
    # A cap for a connection note; the length aimed for in a follow-up.
    limit: int
    # The person as saved with the draft: every field, and the version to send as expected_updated_at next.
    person: PersonResponse
