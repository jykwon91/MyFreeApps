"""Add daily_usage_counters for the per-user daily categorizer cap

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-29

platform_shared.db.models.daily_usage_counter.DailyUsageCounter, written out here so this
revision stays what it was when it ran. One row per bucket (``myquicklist:user:<id>``) per
UTC day; the app prunes old days at startup.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "daily_usage_counters",
        sa.Column("bucket", sa.String(length=100), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.PrimaryKeyConstraint("bucket", "day", name="pk_daily_usage_counters"),
    )


def downgrade() -> None:
    op.drop_table("daily_usage_counters")
