"""Add the ingestion ledger: one row per ingested video and per ingested chapter

Revision ID: 0071
Revises: 0070
Create Date: 2026-12-24

The source sync deduplicated per VIDEO (any lineup row with the video's id)
but ingests per CHAPTER. So two sources listing the same video could ingest it
at once and make duplicate pending lineups, and a sync that stopped partway
through a video left its other chapters un-ingested for good.

``ingestion_chapter`` is keyed UNIQUE on (youtube_video_id,
chapter_start_seconds) across all sources; a sync claims a chapter with
INSERT ... ON CONFLICT before working on it; a chapter that keeps failing is
abandoned after a few attempts. ``ingestion_video`` records which videos a
sync started and which it completed, so a stopped video resumes.

Additive: two new tables, nothing existing changes and no rows are written.
The constraint is NOT put on ``lineup``: hand-made and pack lineups key
``chapter_start_seconds`` on frame-study spans, not YouTube chapters, and the
pack importer inserts by id. Existing lineups (duplicates or not) are left as
they are; a video with lineups and no ``ingestion_video`` row is skipped by
the sync exactly as before. Production runs serve-only (no syncs), so the
tables stay empty there.
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0071"
down_revision = "0070"
branch_labels = None
depends_on = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    ]


def upgrade() -> None:
    op.create_table(
        "ingestion_video",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("youtube_video_id", sa.String(20), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        *_timestamps(),
        sa.UniqueConstraint("youtube_video_id", name="ingestion_video_youtube_video_id_key"),
    )
    op.create_table(
        "ingestion_chapter",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "youtube_video_id",
            sa.String(20),
            sa.ForeignKey("ingestion_video.youtube_video_id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("chapter_start_seconds", sa.Integer(), nullable=False),
        sa.Column("outcome", sa.String(10), nullable=False),
        sa.Column("attempt_count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "lineup_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("lineup.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=False),
        *_timestamps(),
        sa.UniqueConstraint(
            "youtube_video_id", "chapter_start_seconds", name="uq_ingestionchapter_video_start"
        ),
        sa.CheckConstraint(
            "outcome IN ('claimed', 'lineup', 'skipped', 'failed', 'abandoned')",
            name="ck_ingestionchapter_outcome",
        ),
        sa.CheckConstraint("chapter_start_seconds >= 0", name="ck_ingestionchapter_start"),
        sa.CheckConstraint("attempt_count >= 1", name="ck_ingestionchapter_attempt_count"),
    )
    op.create_index("ix_ingestionchapter_lineup_id", "ingestion_chapter", ["lineup_id"])


def downgrade() -> None:
    op.drop_index("ix_ingestionchapter_lineup_id", table_name="ingestion_chapter")
    op.drop_table("ingestion_chapter")
    op.drop_table("ingestion_video")
