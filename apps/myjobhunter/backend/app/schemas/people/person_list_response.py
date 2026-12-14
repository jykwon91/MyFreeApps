"""Body of GET /people."""
from __future__ import annotations

from pydantic import BaseModel

from app.schemas.people.person_response import PersonResponse


class PersonListResponse(BaseModel):
    items: list[PersonResponse]
    total: int
