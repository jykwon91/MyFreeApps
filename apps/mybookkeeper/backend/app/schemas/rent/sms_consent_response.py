"""One text sign-up or STOP/START reply, as the texting account sees it (``GET /sms-consents``).

The IP address and browser stay in the database as proof of the submission;
they don't help the landlord match a sign-up to a tenant, so they aren't sent.
A text reply (``source="text_reply"``) has no name and no wording version.
"""
from __future__ import annotations

import datetime as _dt
import uuid

from pydantic import BaseModel, ConfigDict

from app.core.sms_consent_source import SmsConsentSource


class SmsConsentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    source: SmsConsentSource
    signup_name: str | None
    signup_phone: str
    consented: bool
    consent_version: str | None
    created_at: _dt.datetime
