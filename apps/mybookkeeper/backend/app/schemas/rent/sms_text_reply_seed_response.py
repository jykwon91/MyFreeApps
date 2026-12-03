"""What the E2E helper's STOP or START came to (``app/test_helpers/sms_consent_seed.py``)."""
from __future__ import annotations

from pydantic import BaseModel

from app.services.rent.sms_text_reply_outcome import TextReplyOutcome


class SmsTextReplySeedResponse(BaseModel):
    outcome: TextReplyOutcome
