"""A saved person, as returned by /people."""
from __future__ import annotations

import datetime as _dt
import uuid

from pydantic import BaseModel


class PersonResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    company_id: uuid.UUID
    company_name: str
    application_id: uuid.UUID | None = None

    name: str | None = None
    title: str | None = None
    email: str | None = None
    linkedin_url: str | None = None
    role: str | None = None
    notes: str | None = None
    connection_note: str | None = None
    follow_up_message: str | None = None

    status: str
    status_changed_at: _dt.datetime | None = None
    next_follow_up_on: _dt.date | None = None
    # The follow-up day has arrived, by the user's own calendar.
    follow_up_due: bool
    # In the user's imported LinkedIn connections.
    is_first_degree: bool

    created_at: _dt.datetime
    updated_at: _dt.datetime
