"""Add organizations.receipt_auto_send_since: when automatic rent-receipt sending was switched on.

NULL means off, which is every existing organization, so nothing changes until a host
turns it on. Only receipts queued at or after this moment are sent automatically.

Revision ID: rcptauto261221
Revises: weeklyrcpt261205
Create Date: 2026-12-21
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "rcptauto261221"
down_revision: str | None = "weeklyrcpt261205"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "organizations",
        sa.Column("receipt_auto_send_since", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("organizations", "receipt_auto_send_since")
