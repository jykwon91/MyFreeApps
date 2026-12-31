"""Add place

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-31

A restaurant the owner ate at: an OpenStreetMap element (``provider_ref`` set) or typed in (``manual``, no
ref). ``client_id`` is the phone's own id, unique per user, so a retried offline write is one row.
``(id, user_id)`` is unique so visits reference a place of their own user with a composite foreign key.

Every value is written out, not imported from app code, so this revision stays what it was when it ran.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "place",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.func.gen_random_uuid(), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("client_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("provider", sa.String(16), nullable=False),
        sa.Column("provider_ref", sa.String(64), nullable=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("address", sa.String(400), nullable=True),
        sa.Column("cuisine", sa.String(120), nullable=True),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("list_state", sa.String(16), nullable=True),
        sa.Column("never_nudge", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column(
            "search", postgresql.TSVECTOR(), sa.Computed("to_tsvector('english', name)", persisted=True), nullable=False,
        ),
        *_timestamps(),
        sa.CheckConstraint("provider IN ('osm', 'manual')", name="ck_place_provider"),
        sa.CheckConstraint("list_state IS NULL OR list_state IN ('go_back', 'skip')", name="ck_place_list_state"),
        sa.CheckConstraint("(provider = 'manual') = (provider_ref IS NULL)", name="ck_place_provider_ref"),
        sa.CheckConstraint("char_length(name) BETWEEN 1 AND 200", name="ck_place_name_length"),
        sa.CheckConstraint("lat BETWEEN -90 AND 90", name="ck_place_lat_range"),
        sa.CheckConstraint("lng BETWEEN -180 AND 180", name="ck_place_lng_range"),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("id", "user_id", name="uq_place_id_user"),
        sa.UniqueConstraint("user_id", "client_id", name="uq_place_user_client_id"),
    )
    op.create_index(
        "uq_place_user_provider_ref", "place", ["user_id", "provider", "provider_ref"], unique=True,
        postgresql_where=sa.text("provider_ref IS NOT NULL"),
    )
    op.create_index("ix_place_search", "place", ["search"], postgresql_using="gin")
    op.create_index(
        "ix_place_user_list_state", "place", ["user_id", "list_state"],
        postgresql_where=sa.text("list_state IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_table("place")
