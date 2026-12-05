"""Pydantic schema for PATCH /applicants/{applicant_id}/alternate-contact-email.

The same rules as the contact email: ``null`` or a blank string removes the
address; anything else must be a valid email. ``extra="forbid"`` rejects
stray fields with a 422.
"""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.applicant_constants import APPLICANT_CONTACT_EMAIL_MAX
from app.core.email_addresses import blank_to_none


class ApplicantAlternateEmailRequest(BaseModel):
    alternate_contact_email: EmailStr | None = Field(max_length=APPLICANT_CONTACT_EMAIL_MAX)

    model_config = ConfigDict(extra="forbid")

    @field_validator("alternate_contact_email", mode="before")
    @classmethod
    def _blank_is_none(cls, value: object) -> object:
        return blank_to_none(value)
