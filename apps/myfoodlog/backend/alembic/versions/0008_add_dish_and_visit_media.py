"""Add dish and visit_media

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-31

``dish``: what was eaten on a visit, written by the extractor or the owner, with a stored generated tsvector
over the name (GIN). ``(visit_id, user_id)`` references ``visit(id, user_id)`` (ON DELETE CASCADE).

``visit_media``: one photo of a visit. The row is ``pending`` until both stored sizes exist. ``dish_id`` is
set to NULL when its dish is deleted: the foreign key is ``(dish_id, visit_id, user_id)`` and its SET NULL
names only ``dish_id`` (PostgreSQL 15+), so a photo can only name a dish of its own visit and user.
``storage_key`` is unique.

Every value is written out, not imported from app code, so this revision stays what it was when it ran.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "dish",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.func.gen_random_uuid(), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("visit_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("client_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("reaction", sa.String(16), nullable=True),
        sa.Column("order_again", sa.Boolean(), nullable=True),
        sa.Column("source", sa.String(16), nullable=False),
        sa.Column(
            "search", postgresql.TSVECTOR(), sa.Computed("to_tsvector('english', name)", persisted=True), nullable=False,
        ),
        *_timestamps(),
        sa.CheckConstraint("reaction IS NULL OR reaction IN ('loved', 'fine', 'skip')", name="ck_dish_reaction"),
        sa.CheckConstraint("source IN ('extracted', 'manual')", name="ck_dish_source"),
        sa.CheckConstraint("char_length(name) BETWEEN 1 AND 200", name="ck_dish_name_length"),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["visit_id", "user_id"], ["visit.id", "visit.user_id"], name="fk_dish_visit_user", ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("id", "user_id", name="uq_dish_id_user"),
        sa.UniqueConstraint("id", "visit_id", "user_id", name="uq_dish_id_visit_user"),
        sa.UniqueConstraint("user_id", "client_id", name="uq_dish_user_client_id"),
    )
    op.create_index("ix_dish_visit_user", "dish", ["visit_id", "user_id"])
    op.create_index("ix_dish_search", "dish", ["search"], postgresql_using="gin")

    op.create_table(
        "visit_media",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.func.gen_random_uuid(), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("visit_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("dish_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("client_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("storage_key", sa.String(512), nullable=False),
        sa.Column("thumb_key", sa.String(512), nullable=False),
        sa.Column("content_type", sa.String(32), nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("taken_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(16), server_default="pending", nullable=False),
        *_timestamps(),
        sa.CheckConstraint("status IN ('pending', 'ready')", name="ck_visit_media_status"),
        sa.CheckConstraint("content_type IN ('image/jpeg', 'image/png')", name="ck_visit_media_content_type"),
        sa.CheckConstraint("size_bytes >= 0", name="ck_visit_media_size"),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["dish_id", "visit_id", "user_id"],
            ["dish.id", "dish.visit_id", "dish.user_id"],
            name="fk_visit_media_dish_visit_user",
            ondelete="SET NULL (dish_id)",
        ),
        sa.ForeignKeyConstraint(
            ["visit_id", "user_id"],
            ["visit.id", "visit.user_id"],
            name="fk_visit_media_visit_user",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "client_id", name="uq_visit_media_user_client_id"),
        sa.UniqueConstraint("storage_key", name="uq_visit_media_storage_key"),
        sa.UniqueConstraint("thumb_key", name="uq_visit_media_thumb_key"),
    )
    op.create_index("ix_visit_media_visit_user", "visit_media", ["visit_id", "user_id"])
    op.create_index(
        "ix_visit_media_dish", "visit_media", ["dish_id"], postgresql_where=sa.text("dish_id IS NOT NULL"),
    )
    op.create_index(
        "ix_visit_media_pending", "visit_media", ["created_at"], postgresql_where=sa.text("status = 'pending'"),
    )


def downgrade() -> None:
    op.drop_table("visit_media")
    op.drop_table("dish")
