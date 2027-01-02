"""Marks a user as an App Store review account.

Only the ``create-review-user`` command (``platform_shared.services.review_user_service``) writes it.
The review commands act only on users with a row here, and the lower daily cap
(``user_daily_cap_service``) applies to them alone, so an ordinary account is never disabled, deleted
or capped as a reviewer. The row goes with its user (ON DELETE CASCADE).

Opt-in, like ``DailyUsageCounter`` and ``OperatorSeed``: not exported from
``platform_shared.db.models``. A single-user store app imports it in its own ``app.models`` package and
creates the table in its own Alembic migration. The foreign key points at ``user.id``; an app whose user table
has another name (``users``) calls ``retarget_user_foreign_key`` once, right after importing the model.
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, ForeignKeyConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from platform_shared.db.base import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class ReviewAccount(Base):
    __tablename__ = "review_account"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user.id", ondelete="CASCADE"), primary_key=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now, server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now, server_default=func.now(), onupdate=_now,
    )


def retarget_user_foreign_key(user_table: str) -> None:
    """Point the marker's foreign key at ``<user_table>.id`` instead of ``user.id``.

    For an app whose user table is not called ``user``. Call it once, in the app's ``models`` package right
    after importing ``ReviewAccount``, before the metadata is used: the app's migration then creates the same
    constraint, so the models still match the migrations.
    """
    table = ReviewAccount.__table__
    column = table.c.user_id
    for constraint in [c for c in table.constraints if isinstance(c, ForeignKeyConstraint)]:
        for foreign_key in constraint.elements:
            column.foreign_keys.discard(foreign_key)
            table.foreign_keys.discard(foreign_key)
        table.constraints.discard(constraint)
    table.append_constraint(ForeignKeyConstraint(["user_id"], [f"{user_table}.id"], ondelete="CASCADE"))
