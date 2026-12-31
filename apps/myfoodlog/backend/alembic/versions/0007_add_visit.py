"""Add visit

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-31

One meal at a place: arrival and departure times, the reaction, would-return and notes. It stores the
confirmed place and the times only, never the device's position. ``(place_id, user_id)`` references
``place(id, user_id)`` (ON DELETE CASCADE), so a visit can't point at another user's place. ``search`` is a
stored generated tsvector over the notes, with a GIN index.

Every value is written out, not imported from app code, so this revision stays what it was when it ran.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "visit",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.func.gen_random_uuid(), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("place_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("client_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("visited_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("local_tz", sa.String(64), nullable=False),
        sa.Column("left_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reaction", sa.String(16), nullable=True),
        sa.Column("would_return", sa.Boolean(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("nudge_sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("nudge_dismissed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "search", postgresql.TSVECTOR(),
            sa.Computed("to_tsvector('english', coalesce(notes, ''))", persisted=True), nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("reaction IS NULL OR reaction IN ('loved', 'fine', 'skip')", name="ck_visit_reaction"),
        sa.CheckConstraint("left_at IS NULL OR left_at >= visited_at", name="ck_visit_left_after_arrival"),
        sa.CheckConstraint("notes IS NULL OR char_length(notes) <= 4000", name="ck_visit_notes_length"),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["place_id", "user_id"], ["place.id", "place.user_id"], name="fk_visit_place_user", ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("id", "user_id", name="uq_visit_id_user"),
        sa.UniqueConstraint("user_id", "client_id", name="uq_visit_user_client_id"),
    )
    op.create_index(
        "ix_visit_user_visited", "visit", ["user_id", sa.text("visited_at DESC"), sa.text("id DESC")],
    )
    op.create_index(
        "ix_visit_place_user", "visit", ["place_id", "user_id", sa.text("visited_at DESC"), sa.text("id DESC")],
    )
    op.create_index("ix_visit_search", "visit", ["search"], postgresql_using="gin")


def downgrade() -> None:
    op.drop_table("visit")
