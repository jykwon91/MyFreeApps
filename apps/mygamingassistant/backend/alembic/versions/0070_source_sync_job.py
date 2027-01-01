"""Add source_sync_job: a persisted record of each source sync

Revision ID: 0070
Revises: 0069
Create Date: 2026-12-24

``POST /sources/{id}/sync`` used to hand back a random job id that was never
stored, so the Sources page could not tell a slow sync from a failed one. Each
sync now has a row: queued → running → succeeded / failed, with its counts and
a failure code and short reason. A partial unique index allows one queued/running job
per source.

Additive: a new table, nothing existing changes. Production runs serve-only,
where the sources router is not mounted, so the table stays empty there.
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0070"
down_revision = "0069"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "source_sync_job",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "source_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("source.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("video_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("chapter_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("error_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("skipped_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("error_code", sa.String(40), nullable=True),
        sa.Column("error", sa.String(300), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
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
            "status IN ('queued', 'running', 'succeeded', 'failed')",
            name="ck_sourcesyncjob_status",
        ),
        sa.CheckConstraint(
            "(status IN ('succeeded', 'failed')) = (finished_at IS NOT NULL)",
            name="ck_sourcesyncjob_finished_at",
        ),
        sa.CheckConstraint(
            "CASE status WHEN 'queued' THEN started_at IS NULL "
            "WHEN 'failed' THEN TRUE ELSE started_at IS NOT NULL END",
            name="ck_sourcesyncjob_started_at",
        ),
        sa.CheckConstraint(
            "(status = 'failed') = (error IS NOT NULL)",
            name="ck_sourcesyncjob_error",
        ),
        sa.CheckConstraint(
            "(status = 'failed') = (error_code IS NOT NULL)",
            name="ck_sourcesyncjob_error_code_set",
        ),
        sa.CheckConstraint(
            "error_code IN ('scope_invalid', 'source_deleted', 'list_failed', "
            "'all_videos_failed', 'stale', 'cancelled', 'unexpected')",
            name="ck_sourcesyncjob_error_code",
        ),
        sa.CheckConstraint(
            "video_count >= 0 AND chapter_count >= 0 AND error_count >= 0 AND skipped_count >= 0",
            name="ck_sourcesyncjob_counts",
        ),
    )
    op.create_index(
        "uq_sourcesyncjob_one_active",
        "source_sync_job",
        ["source_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('queued', 'running')"),
    )
    op.create_index(
        "ix_sourcesyncjob_source_created",
        "source_sync_job",
        ["source_id", sa.text("created_at DESC")],
    )


def downgrade() -> None:
    op.drop_index("ix_sourcesyncjob_source_created", table_name="source_sync_job")
    op.drop_index("uq_sourcesyncjob_one_active", table_name="source_sync_job")
    op.drop_table("source_sync_job")
