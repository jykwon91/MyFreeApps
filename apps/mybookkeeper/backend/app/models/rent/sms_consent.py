"""One submission of the public text sign-up page (``/sms-signup``): append-only.

Every submission is a new row, whether the box was ticked or not, so the
history of what a number agreed to, and when, is kept. Nothing is ever looked
up by number on the public side.

App-specific: do not propagate. The rows belong to MyBookkeeper's texting
number rather than to a workspace, so there is no ``organization_id`` /
``user_id``. Only the account in ``SMS_SENDER_USER_ID`` can read them
(``sms_consent_access``). They are kept when any account is deleted: they
are the tenant's record of consent, not an account's data.

``signup_name`` / ``signup_phone`` are PII, encrypted with ``EncryptedString``
and masked in the audit log. ``client_ip`` and ``user_agent`` are kept as the
public inquiry form keeps them.

``phone_hash`` is the keyed lookup code (``app.core.security.
phone_lookup_hash``) of ``signup_phone``. A rent reminder text goes out only
when the newest row with its number's code says yes
(``sms_consent_gate``), found without decrypting any number. It is masked in
the audit log too.
"""
from __future__ import annotations

import datetime as _dt
import uuid

from sqlalchemy import Boolean, CheckConstraint, DateTime, Index, SmallInteger, String, Text, func
from sqlalchemy.dialects.postgresql import INET, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.encrypted_string_type import EncryptedString
from app.core.rent_reminder_constants import PHONE_LOOKUP_HASH_LENGTH
from app.core.sms_consent_constants import (
    SMS_CONSENT_VERSION_MAX_LENGTH,
    SMS_SIGNUP_USER_AGENT_MAX_LENGTH,
)
from app.db.base import Base


class SmsConsent(Base):
    __tablename__ = "sms_consents"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4,
    )
    signup_name: Mapped[str] = mapped_column(EncryptedString(255), nullable=False)
    # E.164, as the reminder sender would text it.
    signup_phone: Mapped[str] = mapped_column(EncryptedString(50), nullable=False)
    # Lookup code of ``signup_phone`` (lowercase hex HMAC-SHA256 of its E.164 form).
    phone_hash: Mapped[str] = mapped_column(String(PHONE_LOOKUP_HASH_LENGTH), nullable=False)
    consented: Mapped[bool] = mapped_column(Boolean, nullable=False)
    consent_version: Mapped[str] = mapped_column(
        String(SMS_CONSENT_VERSION_MAX_LENGTH), nullable=False,
    )
    # The exact words the page showed next to the box.
    consent_text: Mapped[str] = mapped_column(Text, nullable=False)
    client_ip: Mapped[str | None] = mapped_column(INET, nullable=True)
    user_agent: Mapped[str | None] = mapped_column(
        String(SMS_SIGNUP_USER_AGENT_MAX_LENGTH), nullable=True,
    )
    key_version: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=1, server_default="1",
    )
    created_at: Mapped[_dt.datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: _dt.datetime.now(_dt.timezone.utc),
        server_default=func.now(),
    )

    __table_args__ = (
        Index("ix_sms_consents_created_at", "created_at"),
        # The newest answer for one number.
        Index("ix_sms_consents_phone_hash_created_at", "phone_hash", "created_at"),
        CheckConstraint(
            f"length(phone_hash) = {PHONE_LOOKUP_HASH_LENGTH}",
            name="chk_sms_consents_phone_hash_length",
        ),
    )
