"""Body for PATCH /people/{id}: only the fields sent are changed.

``linkedin_url`` is validated by the service, not here: a stored value that
predates the profile-link rule must survive being sent back unchanged.
``company_id`` is not editable.

``expected_updated_at`` is the ``updated_at`` the caller read, sent back as it
came: the update is refused with a 409 when the person has changed since,
unless it would change nothing (a retry of an update that already went
through). Optional while older clients still send none.
"""
from __future__ import annotations

import datetime as _dt
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.person_limits import (
    CONNECTION_NOTE_MAX_LEN,
    FOLLOW_UP_MAX_LEN,
    PERSON_LINKEDIN_URL_MAX_LEN,
    PERSON_NAME_MAX_LEN,
    PERSON_NOTES_MAX_LEN,
    PERSON_STATUS_MAX_LEN,
    PERSON_TITLE_MAX_LEN,
)
from app.schemas.people.person_field_rules import blank_to_none, known_role, known_status


class PersonUpdateRequest(BaseModel):
    application_id: uuid.UUID | None = None
    name: str | None = Field(default=None, max_length=PERSON_NAME_MAX_LEN)
    title: str | None = Field(default=None, max_length=PERSON_TITLE_MAX_LEN)
    email: EmailStr | None = None
    linkedin_url: str | None = Field(default=None, max_length=PERSON_LINKEDIN_URL_MAX_LEN)
    role: str | None = None
    notes: str | None = Field(default=None, max_length=PERSON_NOTES_MAX_LEN)
    status: str | None = Field(default=None, max_length=PERSON_STATUS_MAX_LEN)
    next_follow_up_on: _dt.date | None = None
    connection_note: str | None = Field(default=None, max_length=CONNECTION_NOTE_MAX_LEN)
    follow_up_message: str | None = Field(default=None, max_length=FOLLOW_UP_MAX_LEN)
    expected_updated_at: _dt.datetime | None = None

    model_config = ConfigDict(extra="forbid")

    _blank = field_validator(
        "name", "title", "email", "linkedin_url", "role", "notes", "next_follow_up_on",
        "connection_note", "follow_up_message", mode="before",
    )(blank_to_none)
    _role = field_validator("role")(known_role)
    _status = field_validator("status")(known_status)
