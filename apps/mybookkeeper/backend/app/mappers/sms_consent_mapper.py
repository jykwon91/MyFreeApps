"""Build ``sms_consents`` rows: a public text sign-up, or a STOP/START reply.

A sign-up's stored wording is the server's own for the version the page showed
(the service has already checked the version is current), never text from the
request. A text reply stores only what the text carried.
"""
from __future__ import annotations

import uuid

from app.core.sms_consent_constants import (
    SMS_CONSENT_SOURCE_TEXT_REPLY,
    SMS_CONSENT_SOURCE_WEB_FORM,
    SMS_CONSENT_TEXT,
    SMS_CONSENT_VERSION,
    SMS_SIGNUP_USER_AGENT_MAX_LENGTH,
)
from app.core.security import phone_lookup_hash
from app.models.rent.sms_consent import SmsConsent
from app.schemas.rent.sms_signup_link_request import SmsSignupLinkRequest
from app.schemas.rent.sms_signup_request import SmsSignupRequest


def _user_agent(raw: str | None) -> str | None:
    return (raw or "")[:SMS_SIGNUP_USER_AGENT_MAX_LENGTH] or None


def to_sms_consent(
    payload: SmsSignupRequest, *, client_ip: str | None, user_agent: str | None,
) -> SmsConsent:
    return SmsConsent(
        signup_name=payload.full_name,
        signup_phone=payload.mobile_phone,
        # ``mobile_phone`` is already E.164 (``SmsSignupRequest`` checks it).
        phone_hash=phone_lookup_hash(payload.mobile_phone),
        consented=payload.consent,
        source=SMS_CONSENT_SOURCE_WEB_FORM,
        consent_version=SMS_CONSENT_VERSION,
        consent_text=SMS_CONSENT_TEXT,
        client_ip=client_ip or None,
        user_agent=_user_agent(user_agent),
    )


def to_linked_sms_consent(
    payload: SmsSignupLinkRequest,
    *,
    applicant_id: uuid.UUID,
    client_ip: str | None,
    user_agent: str | None,
) -> SmsConsent:
    """An answer sent through the tenant's own sign-up link: no typed name, the tenant's id instead."""
    return SmsConsent(
        signup_phone=payload.mobile_phone,
        phone_hash=phone_lookup_hash(payload.mobile_phone),
        consented=payload.consent,
        source=SMS_CONSENT_SOURCE_WEB_FORM,
        applicant_id=applicant_id,
        consent_version=SMS_CONSENT_VERSION,
        consent_text=SMS_CONSENT_TEXT,
        client_ip=client_ip or None,
        user_agent=_user_agent(user_agent),
    )


def to_text_reply_consent(*, e164: str, consented: bool, message_sid: str) -> SmsConsent:
    """A STOP (``consented=False``) or START texted from ``e164`` (exactly E.164)."""
    return SmsConsent(
        signup_phone=e164,
        phone_hash=phone_lookup_hash(e164),
        consented=consented,
        source=SMS_CONSENT_SOURCE_TEXT_REPLY,
        provider_message_id=message_sid,
    )
