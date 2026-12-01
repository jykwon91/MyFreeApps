"""Who may see text sign-ups.

Texts go out from the operator's own number, so the sign-ups belong to the one
account that owns texting: ``SMS_SENDER_USER_ID``. Being an admin doesn't
count. With it unset or not a valid id, nobody may.
"""
from __future__ import annotations

import uuid

from app.core.config import settings
from app.core.sms_sender import parse_sms_sender_user_id


def may_view_sms_consents(user_id: uuid.UUID) -> bool:
    sender = parse_sms_sender_user_id(settings.sms_sender_user_id)
    return sender is not None and user_id == sender
