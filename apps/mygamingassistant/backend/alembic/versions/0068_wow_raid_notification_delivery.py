"""Add delivery bookkeeping to wow_raid_notification: no re-send after a crash

Revision ID: 0068
Revises: 0067
Create Date: 2026-12-23

``send_started_at`` marks a message that went to Discord with no recorded
result yet (a crash or failed bookkeeping right after the send), so the
worker can tell a row that may already be delivered from one that never left.
``delivered_message_ids`` keeps the Discord id of each delivered message, in
chunk order, stored in the same transaction that marks the row sent.

Both are additive: existing rows get null / an empty list.
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0068"
down_revision = "0067"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "wow_raid_notification",
        sa.Column("send_started_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "wow_raid_notification",
        sa.Column(
            "delivered_message_ids",
            postgresql.ARRAY(sa.String(32)),
            nullable=False,
            server_default="{}",
        ),
    )
    op.create_check_constraint(
        "ck_wowraidnotif_send_settled",
        "wow_raid_notification",
        "sent_at IS NULL OR send_started_at IS NULL",
    )


def downgrade() -> None:
    op.drop_constraint("ck_wowraidnotif_send_settled", "wow_raid_notification", type_="check")
    op.drop_column("wow_raid_notification", "delivered_message_ids")
    op.drop_column("wow_raid_notification", "send_started_at")
