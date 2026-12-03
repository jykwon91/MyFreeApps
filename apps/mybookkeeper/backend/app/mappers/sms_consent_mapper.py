"""Build the ``sms_consents`` row for one public text sign-up.

The stored wording is the server's own for the version the page showed (the
service has already checked the version is current), never text from the
request.
"""
from __future__ import annotations

from app.core.sms_consent_constants import (
    SMS_CONSENT_TEXT,
    SMS_CONSENT_VERSION,
    SMS_SIGNUP_USER_AGENT_MAX_LENGTH,
)
from app.core.security import phone_lookup_hash
from app.models.rent.sms_consent import SmsConsent
from app.schemas.rent.sms_signup_request import SmsSignupRequest


def to_sms_consent(
    payload: SmsSignupRequest, *, client_ip: str | None, user_agent: str | None,
) -> SmsConsent:
    return SmsConsent(
        signup_name=payload.full_name,
        signup_phone=payload.mobile_phone,
        # ``mobile_phone`` is already E.164 (``SmsSignupRequest`` checks it).
        phone_hash=phone_lookup_hash(payload.mobile_phone),
        consented=payload.consent,
        consent_version=SMS_CONSENT_VERSION,
        consent_text=SMS_CONSENT_TEXT,
        client_ip=client_ip or None,
        user_agent=(user_agent or "")[:SMS_SIGNUP_USER_AGENT_MAX_LENGTH] or None,
    )
