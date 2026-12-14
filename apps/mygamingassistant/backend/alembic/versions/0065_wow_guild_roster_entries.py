"""wow_guild: the roster's entries as Blizzard listed them

Revision ID: 0065
Revises: 0064
Create Date: 2026-12-14
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0065"
down_revision = "0064"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("wow_guild", sa.Column("roster_entries", JSONB(), nullable=True))
    # A roster stored before its entries were kept is asked for again on the scheduler's next run.
    op.execute("UPDATE wow_guild SET roster_checked_at = NULL WHERE member_count IS NOT NULL")


def downgrade() -> None:
    op.drop_column("wow_guild", "roster_entries")
