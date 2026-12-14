"""linkedin connections

The user's LinkedIn connections export. The rows are a copy of a file the user
holds, so the downgrade drops the table and an import brings them back.

Revision ID: linkedin261214
Revises: outreach261214
Create Date: 2026-12-14
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "linkedin261214"
down_revision: str | None = "outreach261214"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "linkedin_connections",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("first_name", sa.String(100), nullable=False),
        sa.Column("last_name", sa.String(100), nullable=False),
        sa.Column("profile_url", sa.Text(), nullable=True),
        sa.Column("linkedin_slug", sa.String(100), nullable=True),
        sa.Column("company_raw", sa.String(300), nullable=False),
        sa.Column("company_key", sa.String(300), nullable=False),
        sa.Column("position", sa.String(200), nullable=False),
        sa.Column("connected_on", sa.Date(), nullable=True),
        sa.Column("imported_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index(
        "ix_linkedin_connections_user_company", "linkedin_connections", ["user_id", "company_key"],
    )
    op.create_index(
        "ix_linkedin_connections_user_slug", "linkedin_connections", ["user_id", "linkedin_slug"],
    )


def downgrade() -> None:
    op.drop_table("linkedin_connections")
