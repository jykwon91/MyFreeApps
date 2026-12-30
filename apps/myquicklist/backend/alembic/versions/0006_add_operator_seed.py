"""Add operator_seed, the marker that stops the boot seed recreating a deleted owner

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-30

``platform_shared.db.models.operator_seed.OperatorSeed``, written out here so this revision stays what it
was when it ran. The table starts empty; the first boot after it writes the row (creating the
operator when there is none, or adopting the one already there), and from then on the seed never
creates an account on its own.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "operator_seed",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.func.gen_random_uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("operator_seed")
