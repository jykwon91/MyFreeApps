"""Body of ``POST /sms-consents/public/{token}``: a tenant's answer through their own link.

The same as the open page's (``SmsSignupRequest``) without the name: the
link says whose answer it is. ``consent`` defaults to False, a "no".
"""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from app.core.sms_consent_constants import SMS_CONSENT_VERSION_MAX_LENGTH
from app.schemas.rent.us_mobile_phone import UsMobilePhone


class SmsSignupLinkRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    mobile_phone: UsMobilePhone
    consent: bool = False
    consent_version: str = Field(min_length=1, max_length=SMS_CONSENT_VERSION_MAX_LENGTH)
