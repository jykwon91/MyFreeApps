"""The full address of a tenant's own text sign-up link, for the landlord to send them."""
from __future__ import annotations

from app.core.config import settings
from app.core.sms_consent_constants import SMS_SIGNUP_PATH


def sms_signup_link_url(token: str) -> str:
    """One tenant's own link, whose answer is saved against that tenant."""
    return f"{settings.frontend_url.rstrip('/')}{SMS_SIGNUP_PATH}/{token}"
