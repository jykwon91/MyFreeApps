"""Make created_at and updated_at NOT NULL on activities, classification_rules, tax_profiles and tax_year_profiles.

The models declare both columns NOT NULL, but ``76b63dd74f54`` and ``b7095fb113a8`` created them nullable (with
``DEFAULT now()``). Every insert the app makes sets them, and the backfills in those migrations relied on the
default, so a NULL is not expected; the upgrade still fills any it finds before it sets NOT NULL, so it can't fail
on old data:

- ``created_at`` takes the row's own ``updated_at`` (the closest known time: the row existed by then), else its
  organization's ``created_at`` (NOT NULL; the row can't be older). Every row has an organization: each
  table's ``organization_id`` is NOT NULL with ``ON DELETE CASCADE``.
- ``updated_at`` then takes ``created_at``.

The ``DEFAULT now()`` stays, so an insert that leaves either column out (the image running before this one never
does: its models always send a value) still works during a rolling deploy.

``SET NOT NULL`` takes ACCESS EXCLUSIVE on each table and scans it to check for NULLs. These are per-organization
settings tables (one tax profile per organization, a tax-year profile per organization and year, an activity per
property, the organization's categorization rules), so the scans are short. ``SET LOCAL lock_timeout = '5s'``
makes the deploy fail fast instead of queueing every read behind a long open transaction.

The downgrade makes the columns nullable again; the backfilled values stay.

Revision ID: tsnotnull261230
Revises: attachtext261230
Create Date: 2026-12-30 00:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "tsnotnull261230"
down_revision: str | None = "attachtext261230"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = ("activities", "classification_rules", "tax_profiles", "tax_year_profiles")
COLUMNS = ("created_at", "updated_at")


def upgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    for table in TABLES:
        op.execute(
            f"UPDATE {table} AS t "
            "SET created_at = COALESCE(t.updated_at, o.created_at) "
            "FROM organizations AS o "
            "WHERE o.id = t.organization_id AND t.created_at IS NULL"
        )
        op.execute(f"UPDATE {table} SET updated_at = created_at WHERE updated_at IS NULL")
        for column in COLUMNS:
            op.alter_column(
                table, column,
                existing_type=sa.DateTime(timezone=True), nullable=False, existing_server_default=sa.func.now(),
            )


def downgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    for table in TABLES:
        for column in COLUMNS:
            op.alter_column(
                table, column,
                existing_type=sa.DateTime(timezone=True), nullable=True, existing_server_default=sa.func.now(),
            )
