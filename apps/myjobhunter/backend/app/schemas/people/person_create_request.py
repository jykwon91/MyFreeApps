"""Body for POST /people."""
from __future__ import annotations

import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.core.person_limits import (
    PERSON_LINKEDIN_URL_MAX_LEN,
    PERSON_NAME_MAX_LEN,
    PERSON_NOTES_MAX_LEN,
    PERSON_TITLE_MAX_LEN,
)
from app.schemas.people.person_field_rules import blank_to_none, canonical_linkedin_url, known_role


class PersonCreateRequest(BaseModel):
    company_id: uuid.UUID
    application_id: uuid.UUID | None = None
    name: str | None = Field(default=None, max_length=PERSON_NAME_MAX_LEN)
    title: str | None = Field(default=None, max_length=PERSON_TITLE_MAX_LEN)
    email: EmailStr | None = None
    linkedin_url: str | None = Field(default=None, max_length=PERSON_LINKEDIN_URL_MAX_LEN)
    role: str | None = None
    notes: str | None = Field(default=None, max_length=PERSON_NOTES_MAX_LEN)

    model_config = ConfigDict(extra="forbid")

    _blank = field_validator(
        "name", "title", "email", "linkedin_url", "role", "notes", mode="before",
    )(blank_to_none)
    _role = field_validator("role")(known_role)
    _linkedin = field_validator("linkedin_url")(canonical_linkedin_url)

    @model_validator(mode="after")
    def _identifiable(self) -> "PersonCreateRequest":
        if self.name is None and self.email is None and self.linkedin_url is None:
            raise ValueError("Add a name, an email or a LinkedIn profile link.")
        return self
