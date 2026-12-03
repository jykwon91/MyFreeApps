"""Full addresses of the public text sign-up page, for the landlord to send a tenant."""
from __future__ import annotations

from app.core.config import settings
from app.core.sms_consent_constants import SMS_SIGNUP_PATH


def sms_signup_url() -> str:
    """The open page, where anyone signs up with their name and number."""
    return f"{settings.frontend_url.rstrip('/')}{SMS_SIGNUP_PATH}"


def sms_signup_link_url(token: str) -> str:
    """One tenant's own link, whose answer is saved against that tenant."""
    return f"{sms_signup_url()}/{token}"
