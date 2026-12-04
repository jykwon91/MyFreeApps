"""A host's choice to keep one rent payment's extra as an overpayment.

By default the FIFO allocator spills whatever a payment pays past the charge it
lands on into the next one. A row here says: for this payment, leave the extra
on that first charge as an overpayment instead. The allocation itself is still
derived on read; only the choice is stored, and deleting the row restores the
default.

The row records the tenant the choice was made under. The ledger honours it
only while the payment is still that tenant's: a payment re-attributed to
someone else lands on that tenant's periods under their own rules, and the
choice applies again if the payment is attributed back.
"""
from __future__ import annotations

import datetime as _dt
import uuid

from sqlalchemy import DateTime, ForeignKey, Index, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class RentKeptOverpayment(Base):
    __tablename__ = "rent_kept_overpayments"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=text("gen_random_uuid()"),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    organization_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    applicant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("applicants.id", ondelete="CASCADE"),
        nullable=False,
    )
    # One choice per payment. Deleting the transaction deletes the choice.
    transaction_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("transactions.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )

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
        onupdate=lambda: _dt.datetime.now(_dt.timezone.utc),
        server_default=func.now(),
    )

    __table_args__ = (
        # The ledger read: every choice for one tenant.
        Index(
            "ix_rent_kept_overpayments_org_applicant",
            "organization_id", "applicant_id",
        ),
        Index("ix_rent_kept_overpayments_user_id", "user_id"),
    )
