"""Add daily_usage_counters, the durable counter behind the interactive AI daily quota

Revision ID: aiquota261220
Revises: linkedin261214
Create Date: 2026-12-20 00:00:00.000000

The opt-in platform_shared ``DailyUsageCounter`` table (same shape as
MyLanguageTutor 0002). One row per bucket per UTC day: ``mjh:ai:user:<id>`` and
``mjh:ai:global``.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "aiquota261220"
down_revision: Union[str, None] = "linkedin261214"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "daily_usage_counters",
        sa.Column("bucket", sa.String(length=100), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("bucket", "day", name="pk_daily_usage_counters"),
    )


def downgrade() -> None:
    op.drop_table("daily_usage_counters")
