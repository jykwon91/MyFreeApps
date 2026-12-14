"""A saved person, as returned by /people."""
from __future__ import annotations

import datetime as _dt
import uuid

from pydantic import BaseModel, ConfigDict


class PersonResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    company_id: uuid.UUID
    application_id: uuid.UUID | None = None

    name: str | None = None
    title: str | None = None
    email: str | None = None
    linkedin_url: str | None = None
    role: str | None = None
    notes: str | None = None

    created_at: _dt.datetime
    updated_at: _dt.datetime

    model_config = ConfigDict(from_attributes=True)
