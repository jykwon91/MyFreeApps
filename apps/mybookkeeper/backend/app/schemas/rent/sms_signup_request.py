"""Body of ``POST /sms-consents/public``, the public text sign-up page.

``consent`` defaults to False: the box is optional and unticked, and a
submission without it is still recorded, as a "no".
"""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from app.core.sms_consent_constants import (
    SMS_CONSENT_VERSION_MAX_LENGTH,
    SMS_SIGNUP_NAME_MAX_LENGTH,
)
from app.schemas.rent.us_mobile_phone import UsMobilePhone


class SmsSignupRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    full_name: str = Field(min_length=1, max_length=SMS_SIGNUP_NAME_MAX_LENGTH)
    mobile_phone: UsMobilePhone
    consent: bool = False
    consent_version: str = Field(min_length=1, max_length=SMS_CONSENT_VERSION_MAX_LENGTH)
