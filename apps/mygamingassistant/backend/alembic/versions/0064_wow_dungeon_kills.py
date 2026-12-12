"""wow_character_daily_metric: completed dungeon runs and the most-killed boss

Revision ID: 0064
Revises: 0063
Create Date: 2026-12-12
"""
import sqlalchemy as sa
from alembic import op

revision = "0064"
down_revision = "0063"
branch_labels = None
depends_on = None

TABLE = "wow_character_daily_metric"


def upgrade() -> None:
    op.add_column(TABLE, sa.Column("dungeon_kills", sa.Integer(), nullable=True))
    op.add_column(TABLE, sa.Column("top_boss_kills", sa.Integer(), nullable=True))
    op.add_column(TABLE, sa.Column("top_boss_dungeon", sa.String(80), nullable=True))


def downgrade() -> None:
    op.drop_column(TABLE, "top_boss_dungeon")
    op.drop_column(TABLE, "top_boss_kills")
    op.drop_column(TABLE, "dungeon_kills")
