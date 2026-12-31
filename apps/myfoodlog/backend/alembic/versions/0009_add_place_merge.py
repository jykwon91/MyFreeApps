"""Add place_merge and deleted_record

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-31

A place that was merged into another, kept so a delayed offline write (a visit for the merged-away place's id,
or a replay of its creation by ``client_id``) still finds the surviving place. ``from_place_id`` has no foreign
key: the place is gone. ``(into_place_id, user_id)`` references ``place(id, user_id)`` (ON DELETE CASCADE).
The merged-away place's OpenStreetMap element is kept too (``from_provider``, ``from_provider_ref``), so it
isn't recreated under a new ``client_id``.

``deleted_record`` keeps the ``client_id`` of a place, visit, dish or photo the owner deleted, so a stale offline
create of it is refused instead of bringing it back.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "place_merge",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.func.gen_random_uuid(), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("from_place_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("from_client_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("from_provider", sa.String(16), nullable=False),
        sa.Column("from_provider_ref", sa.String(64), nullable=True),
        sa.Column("into_place_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["into_place_id", "user_id"],
            ["place.id", "place.user_id"],
            name="fk_place_merge_into_place_user",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "from_place_id", name="uq_place_merge_user_from_place"),
        sa.UniqueConstraint("user_id", "from_client_id", name="uq_place_merge_user_from_client"),
        sa.CheckConstraint("from_provider IN ('osm', 'manual')", name="ck_place_merge_from_provider"),
        sa.CheckConstraint(
            "(from_provider = 'manual') = (from_provider_ref IS NULL)", name="ck_place_merge_from_provider_ref",
        ),
    )
    op.create_index("ix_place_merge_into_place_user", "place_merge", ["into_place_id", "user_id"])
    op.create_index(
        "uq_place_merge_user_from_provider_ref", "place_merge", ["user_id", "from_provider", "from_provider_ref"],
        unique=True, postgresql_where=sa.text("from_provider_ref IS NOT NULL"),
    )

    op.create_table(
        "deleted_record",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.func.gen_random_uuid(), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("entity", sa.String(16), nullable=False),
        sa.Column("client_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("entity IN ('place', 'visit', 'dish', 'media')", name="ck_deleted_record_entity"),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "entity", "client_id", name="uq_deleted_record_user_entity_client"),
    )


def downgrade() -> None:
    op.drop_table("deleted_record")
    op.drop_table("place_merge")
