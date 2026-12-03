"""A stored text sign-up, whole, as the E2E helpers read it back (``app/test_helpers/sms_consent_seed.py``)."""
from __future__ import annotations

import uuid

from pydantic import IPvAnyAddress

from app.schemas.rent.sms_consent_response import SmsConsentResponse


class SmsConsentStored(SmsConsentResponse):
    consent_text: str | None
    provider_message_id: str | None
    # INET comes back from asyncpg as an ipaddress object, and from SQLite as text.
    client_ip: IPvAnyAddress | None
    user_agent: str | None
    applicant_id: uuid.UUID | None
