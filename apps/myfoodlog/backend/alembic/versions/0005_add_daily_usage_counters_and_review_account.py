"""Add daily_usage_counters (daily caps) and review_account (App Review marker)

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-31

``platform_shared.db.models.daily_usage_counter.DailyUsageCounter`` and the app's own
``ReviewAccount`` (``app.models.user.review_account``, from the shared ``ReviewAccountMixin``), written out here so this revision stays what
it was when it ran. One counter row per bucket (``myfoodlog:user:<id>:places`` or ``:extract``) per UTC day;
the app prunes old days at startup. ``review_account`` marks the users the review commands may act on and the
lower daily caps apply to; its row cascades with the user.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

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
    op.create_table(
        "review_account",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )


def downgrade() -> None:
    op.drop_table("review_account")
    op.drop_table("daily_usage_counters")
