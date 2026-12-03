"""A tenant's own text sign-up link: the landlord copies it from the tenant's
Rent reminders card and sends it, and the tenant's answer is saved against
that tenant.

The token is random (``SMS_SIGNUP_LINK_TOKEN_BYTES`` of ``secrets.
token_urlsafe``) and only its keyed code is stored. A link works for
``SMS_SIGNUP_LINK_TTL_DAYS`` and stops working once it records a yes.
"""
from typing import Final

from app.core.rent_reminder_constants import PHONE_LOOKUP_HASH_LENGTH

SMS_SIGNUP_LINK_TTL_DAYS: Final = 30
SMS_SIGNUP_LINK_TOKEN_BYTES: Final = 32
# ``token_urlsafe(32)`` is 43 characters; anything far longer isn't a token.
SMS_SIGNUP_LINK_TOKEN_MAX_LENGTH: Final = 128
SMS_SIGNUP_LINK_TOKEN_HASH_LENGTH: Final = PHONE_LOOKUP_HASH_LENGTH

# The same words for an unknown, expired or used link, so the page can't be
# used to tell which links ever existed.
SMS_SIGNUP_LINK_INVALID_DETAIL: Final = (
    "This sign-up link has expired or was already used. Ask your landlord for a new one."
)

# Opening the page checks the link once; the form's send counts against the
# sign-up page's own limit.
SMS_SIGNUP_LINK_CHECK_RATE_LIMIT_MAX: Final = 30
SMS_SIGNUP_LINK_CHECK_RATE_LIMIT_WINDOW_SECONDS: Final = 3600
# Per landlord: each click of "Copy sign-up link" makes a new link.
SMS_SIGNUP_LINK_CREATE_RATE_LIMIT_MAX: Final = 30
SMS_SIGNUP_LINK_CREATE_RATE_LIMIT_WINDOW_SECONDS: Final = 3600

CONTACT_PHONE_CHANGED_EVENT: Final = "contact_phone_changed"
