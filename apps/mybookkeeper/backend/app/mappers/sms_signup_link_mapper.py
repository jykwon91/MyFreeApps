"""Build ``sms_signup_links`` rows."""
from __future__ import annotations

import datetime as _dt
import uuid

from app.core.security import sms_signup_link_token_hash
from app.core.sms_signup_link_constants import SMS_SIGNUP_LINK_TTL_DAYS
from app.models.rent.sms_signup_link import SmsSignupLink


def to_sms_signup_link(
    *,
    token: str,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    applicant_id: uuid.UUID,
    now: _dt.datetime,
) -> SmsSignupLink:
    """A new link for the tenant, storing only the code of ``token``."""
    return SmsSignupLink(
        organization_id=organization_id,
        user_id=user_id,
        applicant_id=applicant_id,
        token_hash=sms_signup_link_token_hash(token),
        expires_at=now + _dt.timedelta(days=SMS_SIGNUP_LINK_TTL_DAYS),
        created_at=now,
        updated_at=now,
    )
