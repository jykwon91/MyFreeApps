"""Add source_sync_job.abandoned_count: chapters a sync gave up on for good

Revision ID: 0074
Revises: 0073
Create Date: 2026-12-29

A chapter that keeps failing is abandoned after a few attempts and no sync tries it again until an
operator resets it, so the sync that abandons one says so: ``abandoned_count`` is that sync's number
(a sync that abandoned none keeps the default 0, and so do the jobs already in the table). The
non-negative CHECK that covers the other counts is replaced to cover this one too. Downgrade puts
the old CHECK back and drops the column.
"""
import sqlalchemy as sa
from alembic import op

revision = "0074"
down_revision = "0073"
branch_labels = None
depends_on = None

_OLD = "video_count >= 0 AND chapter_count >= 0 AND error_count >= 0 AND skipped_count >= 0"


def upgrade() -> None:
    op.add_column("source_sync_job", sa.Column("abandoned_count", sa.Integer(), nullable=False, server_default="0"))
    op.drop_constraint("ck_sourcesyncjob_counts", "source_sync_job", type_="check")
    op.create_check_constraint("ck_sourcesyncjob_counts", "source_sync_job", f"{_OLD} AND abandoned_count >= 0")


def downgrade() -> None:
    op.drop_constraint("ck_sourcesyncjob_counts", "source_sync_job", type_="check")
    op.create_check_constraint("ck_sourcesyncjob_counts", "source_sync_job", _OLD)
    op.drop_column("source_sync_job", "abandoned_count")
