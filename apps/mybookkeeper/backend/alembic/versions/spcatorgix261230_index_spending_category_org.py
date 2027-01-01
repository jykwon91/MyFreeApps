"""Index spending_categories.organization_id over every row, as the model declares

Revision ID: spcatorgix261230
Revises: tsnotnull261230
Create Date: 2026-12-30 00:00:00.000000

``perscat261123`` gave the tenant key only partial indexes (``WHERE archived_at IS NULL``), which a query without
that condition can't use: listing an organization's categories with the archived ones
(``spending_category_repo.list_for_org(include_archived=True)``) and the ``ON DELETE CASCADE`` from
``organizations`` both read the whole table (measured on Postgres 18 at 50k rows: a 1.6 ms sequential scan
before, a 0.08 ms bitmap index scan after). The model's ``index=True`` is right; this builds
``ix_spending_categories_organization_id``.

This is a plain CREATE INDEX, not CONCURRENTLY: alembic runs each upgrade in a transaction, where CONCURRENTLY
can't run, and no MyBookkeeper migration uses it. It takes a SHARE lock, so writes to the table wait while it
builds; reads don't. A table of a few categories per organization builds in milliseconds, and ``lock_timeout``
makes the migration fail rather than queue behind a long-running transaction and hold up every write behind it.
"""
from collections.abc import Sequence

from alembic import op

revision: str = "spcatorgix261230"
down_revision: str | None = "tsnotnull261230"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INDEX = "ix_spending_categories_organization_id"
TABLE = "spending_categories"


def upgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.create_index(INDEX, TABLE, ["organization_id"])


def downgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.drop_index(INDEX, table_name=TABLE)
