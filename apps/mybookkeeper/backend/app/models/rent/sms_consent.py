"""One answer a number gave about rent reminder texts: append-only.

``source`` says where the answer came from:

- ``web_form``: a submission of the public text sign-up page, whether the
  box was ticked or not, with the exact wording shown and its version, and the
  submitter's IP and browser. From the open page (``/sms-signup``) it has the
  typed name; from a tenant's own link (``/sms-signup/<token>``) it has no
  name and ``applicant_id`` says which tenant the landlord sent the link to.
- ``text_reply``: a STOP (a no) or START (a yes) texted to the reminder
  number (``sms_keyword_service``). It has the number and Twilio's
  MessageSid (``provider_message_id``), and nothing the tenant didn't send:
  no name, no wording, no IP. The MessageSid is unique, so Twilio sending the
  same text twice records it once.

Every answer is a new row, so the history of what a number agreed to, and
when, is kept. Nothing is ever looked up by number on the public side.

App-specific: do not propagate. The rows belong to MyBookkeeper's texting
number rather than to a workspace, so there is no ``organization_id`` /
``user_id``. ``applicant_id`` is set to NULL when that tenant is deleted:
the answer outlives the tenant record. Only the account in ``SMS_SENDER_USER_ID`` can read them
(``sms_consent_access``). They are kept when any account is deleted: they
are the tenant's record of consent, not an account's data.

``signup_name`` (web form only) / ``signup_phone`` are PII, encrypted with ``EncryptedString``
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

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import INET, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.encrypted_string_type import EncryptedString
from app.core.rent_reminder_constants import (
    MAX_PROVIDER_MESSAGE_ID_LENGTH,
    PHONE_LOOKUP_HASH_LENGTH,
)
from app.core.sms_consent_constants import (
    SMS_CONSENT_SOURCE_FIELDS_CHECK,
    SMS_CONSENT_SOURCE_MAX_LENGTH,
    SMS_CONSENT_SOURCE_WEB_FORM,
    SMS_CONSENT_SOURCES_SQL,
    SMS_CONSENT_VERSION_MAX_LENGTH,
    SMS_SIGNUP_USER_AGENT_MAX_LENGTH,
)
from app.core.sms_consent_source import SmsConsentSource
from app.db.base import Base


class SmsConsent(Base):
    __tablename__ = "sms_consents"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4,
    )
    # The name typed on the open sign-up page; a text reply, and an answer sent
    # through a tenant's own link, have none.
    signup_name: Mapped[str | None] = mapped_column(EncryptedString(255), nullable=True)
    # E.164, as the reminder sender would text it.
    signup_phone: Mapped[str] = mapped_column(EncryptedString(50), nullable=False)
    # Lookup code of ``signup_phone`` (lowercase hex HMAC-SHA256 of its E.164 form).
    phone_hash: Mapped[str] = mapped_column(String(PHONE_LOOKUP_HASH_LENGTH), nullable=False)
    consented: Mapped[bool] = mapped_column(Boolean, nullable=False)
    source: Mapped[SmsConsentSource] = mapped_column(
        String(SMS_CONSENT_SOURCE_MAX_LENGTH),
        nullable=False,
        # Only for an insert that leaves it out, which is what the sign-up
        # page's code did before text replies were recorded.
        server_default=SMS_CONSENT_SOURCE_WEB_FORM,
    )
    # Web form only: the tenant whose own sign-up link sent this answer.
    applicant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("applicants.id", ondelete="SET NULL"),
        nullable=True,
    )
    # Twilio's MessageSid of a text reply.
    provider_message_id: Mapped[str | None] = mapped_column(
        String(MAX_PROVIDER_MESSAGE_ID_LENGTH), nullable=True,
    )
    # Web form only: the version and exact words the page showed next to the box.
    consent_version: Mapped[str | None] = mapped_column(
        String(SMS_CONSENT_VERSION_MAX_LENGTH), nullable=True,
    )
    consent_text: Mapped[str | None] = mapped_column(Text, nullable=True)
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
        # The newest answer sent through one tenant's link.
        Index("ix_sms_consents_applicant_id_created_at", "applicant_id", "created_at"),
        CheckConstraint(
            f"length(phone_hash) = {PHONE_LOOKUP_HASH_LENGTH}",
            name="chk_sms_consents_phone_hash_length",
        ),
        CheckConstraint(f"source IN {SMS_CONSENT_SOURCES_SQL}", name="chk_sms_consents_source"),
        CheckConstraint(SMS_CONSENT_SOURCE_FIELDS_CHECK, name="chk_sms_consents_source_fields"),
        # One row per Twilio message, however often Twilio sends it.
        Index(
            "uq_sms_consents_provider_message_id",
            "provider_message_id",
            unique=True,
            postgresql_where=text("provider_message_id IS NOT NULL"),
            sqlite_where=text("provider_message_id IS NOT NULL"),
        ),
    )
