"""A STOP or START for the E2E helpers to record as if texted (``app/test_helpers/sms_consent_seed.py``)."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class SmsTextReplySeedRequest(BaseModel):
    # Exactly E.164, as Twilio sends ``From``.
    phone: str
    keyword: Literal["stop", "start"]
    message_sid: str
