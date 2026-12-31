"""Add place_merge

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-31

A place that was merged into another, kept so a delayed offline write (a visit for the merged-away place's id,
or a replay of its creation by ``client_id``) still finds the surviving place. ``from_place_id`` has no foreign
key: the place is gone. ``(into_place_id, user_id)`` references ``place(id, user_id)`` (ON DELETE CASCADE).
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
    )
    op.create_index("ix_place_merge_into_place_user", "place_merge", ["into_place_id", "user_id"])


def downgrade() -> None:
    op.drop_table("place_merge")
