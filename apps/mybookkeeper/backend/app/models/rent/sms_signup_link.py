"""A tenant's own text sign-up link, made when the landlord copies it from the
tenant's Rent reminders card.

Only ``token_hash`` (``app.core.security.sms_signup_link_token_hash`` of the
random token in the link) is stored, so the table can't be turned back into
working links. A link is live until ``expires_at`` and while ``used_at`` is
empty. A yes sent through any of the tenant's links sets ``used_at`` on all of
their live links, and so does the landlord changing the tenant's number, so an
old link can't undo either. A no leaves them live, so the tenant can still
change their mind.

``user_id`` is the landlord who owns the tenant record (and gets the email
when a yes changes the number on file).
"""
from __future__ import annotations

import datetime as _dt
import uuid

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.sms_signup_link_constants import SMS_SIGNUP_LINK_TOKEN_HASH_LENGTH
from app.db.base import Base


class SmsSignupLink(Base):
    __tablename__ = "sms_signup_links"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=text("gen_random_uuid()"),
    )
    organization_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    applicant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("applicants.id", ondelete="CASCADE"),
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(
        String(SMS_SIGNUP_LINK_TOKEN_HASH_LENGTH), nullable=False,
    )
    expires_at: Mapped[_dt.datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[_dt.datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[_dt.datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: _dt.datetime.now(_dt.timezone.utc),
        server_default=func.now(),
    )
    updated_at: Mapped[_dt.datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: _dt.datetime.now(_dt.timezone.utc),
        server_default=func.now(),
        onupdate=lambda: _dt.datetime.now(_dt.timezone.utc),
    )

    __table_args__ = (
        Index("uq_sms_signup_links_token_hash", "token_hash", unique=True),
        Index("ix_sms_signup_links_applicant_id", "applicant_id"),
        Index("ix_sms_signup_links_organization_id", "organization_id"),
        Index("ix_sms_signup_links_user_id", "user_id"),
        CheckConstraint(
            f"length(token_hash) = {SMS_SIGNUP_LINK_TOKEN_HASH_LENGTH}",
            name="chk_sms_signup_links_token_hash_length",
        ),
        CheckConstraint("expires_at > created_at", name="chk_sms_signup_links_expiry"),
    )
