"""Add lists, entries and category corrections

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-27

The capture data: ``quick_list`` (the lists, one built-in Unsorted per user),
``entry`` (each captured note, always on a list, idempotent on the device's
``client_id``) and ``category_correction`` (the owner's moves, which the
categorizer reads back as few-shot examples). Starter lists are seeded by the
app on first use, not here: they belong to a user.

Enum values are written out (not read from app code) so this revision stays
what it was when it ran.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "quick_list",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.func.gen_random_uuid(), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
        sa.Column("is_system", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        *_timestamps(),
        sa.CheckConstraint("kind IN ('plain', 'checklist', 'consume')", name="ck_quick_list_kind"),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_quick_list_user_id", "quick_list", ["user_id"])
    op.create_index(
        "uq_quick_list_user_name", "quick_list", ["user_id", sa.text("lower(name)")], unique=True,
    )
    op.create_index(
        "uq_quick_list_user_system", "quick_list", ["user_id"], unique=True,
        postgresql_where=sa.text("is_system"),
    )

    op.create_table(
        "entry",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.func.gen_random_uuid(), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("list_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("client_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("category_status", sa.String(16), server_default="pending", nullable=False),
        sa.Column("confidence", sa.Float(), nullable=True),
        sa.Column("category_error", sa.String(64), nullable=True),
        sa.Column("category_attempts", sa.SmallInteger(), server_default="0", nullable=False),
        sa.Column("category_attempted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("done", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("consume_tag", sa.String(16), nullable=True),
        *_timestamps(),
        sa.CheckConstraint(
            "category_status IN ('pending', 'sorted', 'corrected', 'failed')", name="ck_entry_category_status",
        ),
        sa.CheckConstraint(
            "consume_tag IS NULL OR consume_tag IN ('movie', 'show', 'podcast', 'other')",
            name="ck_entry_consume_tag",
        ),
        sa.CheckConstraint(
            "confidence IS NULL OR (confidence >= 0 AND confidence <= 1)", name="ck_entry_confidence",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["list_id"], ["quick_list.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "client_id", name="uq_entry_user_client_id"),
    )
    op.create_index("ix_entry_user_captured", "entry", ["user_id", "captured_at", "id"])
    op.create_index("ix_entry_list_captured", "entry", ["list_id", "captured_at", "id"])
    op.create_index(
        "ix_entry_user_uncategorized", "entry", ["user_id", "captured_at"],
        postgresql_where=sa.text("category_status IN ('pending', 'failed')"),
    )

    op.create_table(
        "category_correction",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.func.gen_random_uuid(), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("entry_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("list_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("entry_text", sa.Text(), nullable=False),
        *_timestamps(),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["entry_id"], ["entry.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["list_id"], ["quick_list.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_category_correction_user_created", "category_correction", ["user_id", "created_at"])
    op.create_index("ix_category_correction_list_id", "category_correction", ["list_id"])
    op.create_index(
        "uq_category_correction_entry_id", "category_correction", ["entry_id"], unique=True,
        postgresql_where=sa.text("entry_id IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_table("category_correction")
    op.drop_table("entry")
    op.drop_table("quick_list")
