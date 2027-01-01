"""Records that a single-user deployment's operator account has been seeded.

The boot seed (``platform_shared.services.operator_seed_service.seed_operator_once``) creates the
operator only while this table is empty. Without the marker, "no such user" could not tell a fresh
database from an owner who deleted their account in the app, and the next restart would recreate
that account empty. A row is written in the same transaction as the seed (or when an existing
deployment first boots with it) and is never deleted by the app: the account's deletion does not
reach it, because it holds no foreign key to the user.

Opt-in, like ``DailyUsageCounter``: not exported from ``platform_shared.db.models``. A single-user
app imports it in its own ``app.models`` package and creates the table in its own Alembic migration.
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from platform_shared.db.base import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class OperatorSeed(Base):
    __tablename__ = "operator_seed"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid(),
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now, server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now, server_default=func.now(), onupdate=_now,
    )
