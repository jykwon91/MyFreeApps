"""Add pending_rent_receipts.auto_send_attempts and last_auto_send_attempt_at.

Automatic sending counts the sends that claim a receipt, so it can back off and stop
retrying one Gmail keeps rejecting (each claim takes a receipt number). Additive:
existing rows start at 0 attempts, so nothing is limited until it is tried again.

Revision ID: rcptbackoff261221
Revises: rcptauto261221
Create Date: 2026-12-21
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "rcptbackoff261221"
down_revision: str | None = "rcptauto261221"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "pending_rent_receipts",
        sa.Column("auto_send_attempts", sa.SmallInteger(), nullable=False, server_default="0"),
    )
    op.add_column(
        "pending_rent_receipts",
        sa.Column("last_auto_send_attempt_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_check_constraint(
        "chk_pending_rent_receipt_auto_send_attempts",
        "pending_rent_receipts",
        "auto_send_attempts >= 0",
    )


def downgrade() -> None:
    op.drop_constraint("chk_pending_rent_receipt_auto_send_attempts", "pending_rent_receipts", type_="check")
    op.drop_column("pending_rent_receipts", "last_auto_send_attempt_at")
    op.drop_column("pending_rent_receipts", "auto_send_attempts")
