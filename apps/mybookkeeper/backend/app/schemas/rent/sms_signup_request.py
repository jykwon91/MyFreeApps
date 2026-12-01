"""Body of ``POST /sms-consents/public``, the public text sign-up page.

``consent`` defaults to False: the box is optional and unticked, and a
submission without it is still recorded, as a "no".
"""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.sms_consent_constants import (
    SMS_CONSENT_VERSION_MAX_LENGTH,
    SMS_SIGNUP_NAME_MAX_LENGTH,
    SMS_SIGNUP_PHONE_INPUT_MAX_LENGTH,
)
from app.core.us_mobile_number import to_us_mobile_e164


class SmsSignupRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    full_name: str = Field(min_length=1, max_length=SMS_SIGNUP_NAME_MAX_LENGTH)
    mobile_phone: str = Field(min_length=1, max_length=SMS_SIGNUP_PHONE_INPUT_MAX_LENGTH)
    consent: bool = False
    consent_version: str = Field(min_length=1, max_length=SMS_CONSENT_VERSION_MAX_LENGTH)

    @field_validator("mobile_phone")
    @classmethod
    def _us_mobile_number(cls, value: str) -> str:
        e164 = to_us_mobile_e164(value)
        if e164 is None:
            raise ValueError("Enter a US mobile number, like (713) 555-0100.")
        return e164
