"""Pydantic schema for PATCH /applicants/{applicant_id}/contact-phone.

``null`` or a blank string removes the number; anything else must read as a
phone number, and is stored in E.164 (``+17135550100``), the form rent
reminder texts and text sign-ups match on. A number with no country code is
read as North American. ``extra="forbid"`` rejects stray fields with a 422.
"""
from __future__ import annotations

from platform_shared.services.phone_number import to_e164
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.applicant_constants import APPLICANT_CONTACT_PHONE_MAX


class ApplicantContactPhoneRequest(BaseModel):
    contact_phone: str | None = Field(max_length=APPLICANT_CONTACT_PHONE_MAX)

    model_config = ConfigDict(extra="forbid")

    @field_validator("contact_phone")
    @classmethod
    def _e164(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        e164 = to_e164(value)
        if e164 is None:
            raise ValueError("Enter a phone number, like (713) 555-0100.")
        return e164
