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

Two new tables, and ``source_sync_job``'s error-code CHECK (from 0070) is
dropped and re-added with ``classifier_unavailable`` (the classifier can't work
at all, so a sync stops); that takes a brief ACCESS EXCLUSIVE lock on
``source_sync_job``. Upgrade writes no rows. Downgrade rewrites any
``classifier_unavailable`` job to ``unexpected`` before restoring the 0070 CHECK.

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


# source_sync_job's error codes as of 0070.
_ERROR_CODES = (
    "scope_invalid", "source_deleted", "list_failed", "all_videos_failed", "stale", "cancelled", "unexpected",
)


def _replace_error_codes(codes: tuple[str, ...]) -> None:
    op.drop_constraint("ck_sourcesyncjob_error_code", "source_sync_job", type_="check")
    listed = ", ".join(f"'{code}'" for code in codes)
    op.create_check_constraint("ck_sourcesyncjob_error_code", "source_sync_job", f"error_code IN ({listed})")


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
        sa.CheckConstraint("attempt_count >= 0", name="ck_ingestionchapter_attempt_count"),
        sa.CheckConstraint("outcome = 'lineup' OR lineup_id IS NULL", name="ck_ingestionchapter_lineup_id"),
    )
    op.create_index("ix_ingestionchapter_lineup_id", "ingestion_chapter", ["lineup_id"])
    _replace_error_codes(_ERROR_CODES + ("classifier_unavailable",))


def downgrade() -> None:
    # The old CHECK doesn't know the new code: such jobs read as "unexpected".
    op.execute("UPDATE source_sync_job SET error_code = 'unexpected' WHERE error_code = 'classifier_unavailable'")
    _replace_error_codes(_ERROR_CODES)
    op.drop_index("ix_ingestionchapter_lineup_id", table_name="ingestion_chapter")
    op.drop_table("ingestion_chapter")
    op.drop_table("ingestion_video")
