"""Keep a rent payment's extra as an overpayment

A landlord can mark one rent payment so that what it pays past the first
charge it lands on stays there as an overpayment instead of rolling into the
next period. ``rent_kept_overpayments`` holds that choice: one row per marked
payment with the fixed amount kept, the payment's amount at the time and the
charge it was kept on, deleted when the landlord changes their mind. The
allocation is still computed on read; nothing about the payment's transaction
changes.

Purely additive: a new, empty table, so every existing ledger reads exactly as
before.

Revision ID: rentkeepover261204
Revises: smslink261204
Create Date: 2026-12-04
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "rentkeepover261204"
down_revision: str | None = "smslink261204"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TABLE = "rent_kept_overpayments"


def upgrade() -> None:
    op.create_table(
        _TABLE,
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            nullable=False,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "organization_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "applicant_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("applicants.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "transaction_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("transactions.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("kept_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("payment_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column(
            "charge_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("rent_charges.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint(
            "kept_amount > 0 AND kept_amount <= payment_amount",
            name="ck_rent_kept_overpayments_amount",
        ),
    )
    op.create_index(
        "ix_rent_kept_overpayments_org_applicant",
        _TABLE,
        ["organization_id", "applicant_id"],
    )
    op.create_index("ix_rent_kept_overpayments_user_id", _TABLE, ["user_id"])
    op.create_index("ix_rent_kept_overpayments_charge_id", _TABLE, ["charge_id"])


def downgrade() -> None:
    op.drop_index("ix_rent_kept_overpayments_charge_id", table_name=_TABLE)
    op.drop_index("ix_rent_kept_overpayments_user_id", table_name=_TABLE)
    op.drop_index("ix_rent_kept_overpayments_org_applicant", table_name=_TABLE)
    op.drop_table(_TABLE)
