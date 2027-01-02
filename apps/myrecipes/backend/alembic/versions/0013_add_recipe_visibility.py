"""Add recipe.visibility: new recipes are private, existing ones stay public

Revision ID: 0013
Revises: 0012
Create Date: 2027-01-01

Until now every recipe was readable by anyone. The column's default is 'private' for
rows created from here on; the rows that already exist are set to 'public' so what the
site shows today does not change. Owners make a recipe private (or public) themselves.
The App Review account's sample recipes (``review_account``, from 0012) are not public
content, so they are set private after the backfill.

Not safely reversible: code from before this change has no visibility filter, so going
back to it (or downgrading) would expose every private recipe to anyone.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "recipe",
        sa.Column("visibility", sa.String(length=16), nullable=False, server_default="public"),
    )
    op.alter_column("recipe", "visibility", server_default="private")
    op.execute(
        "UPDATE recipe SET visibility = 'private' "
        "WHERE user_id IN (SELECT user_id FROM review_account)"
    )
    op.create_check_constraint("ck_recipe_visibility", "recipe", "visibility IN ('private', 'public')")


def downgrade() -> None:
    op.drop_constraint("ck_recipe_visibility", "recipe", type_="check")
    op.drop_column("recipe", "visibility")
