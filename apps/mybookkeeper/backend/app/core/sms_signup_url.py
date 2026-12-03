"""The full address of the public text sign-up page, for the landlord to send a tenant."""
from __future__ import annotations

from app.core.config import settings
from app.core.sms_consent_constants import SMS_SIGNUP_PATH


def sms_signup_url() -> str:
    return f"{settings.frontend_url.rstrip('/')}{SMS_SIGNUP_PATH}"
