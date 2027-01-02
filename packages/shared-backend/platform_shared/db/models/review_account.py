"""Marks a user as an App Store review account: every column except ``user_id``.

Only the ``create-review-user`` command (``platform_shared.services.review_user_service``) writes it.
The review commands act only on users with a row here, and the lower daily cap
(``user_daily_cap_service``) applies to them alone, so an ordinary account is never disabled, deleted
or capped as a reviewer. The row goes with its user (ON DELETE CASCADE).

Each app declares the concrete model with ``user_id``, whose foreign key names the app's own user table
(the ``ClientErrorReportMixin`` shape), and creates the table in its own Alembic migration::

    class ReviewAccount(ReviewAccountMixin, Base):
        user_id: Mapped[uuid.UUID] = mapped_column(
            UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True,
        )
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, func
from sqlalchemy.orm import Mapped, mapped_column

REVIEW_ACCOUNT_TABLE = "review_account"


def _now() -> datetime:
    return datetime.now(timezone.utc)


class ReviewAccountMixin:
    __tablename__ = REVIEW_ACCOUNT_TABLE

    if TYPE_CHECKING:
        # Declared by each app's model, whose foreign key names its user table.
        user_id: Mapped[uuid.UUID]

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now, server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now, server_default=func.now(), onupdate=_now,
    )
