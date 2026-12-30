"""Drop ix_spending_category_org_live, which uq_spending_category_name_live already covers

Revision ID: spcatlivedrop261230
Revises: spcatorgix261230
Create Date: 2026-12-30 00:00:00.000000

``ix_spending_category_org_live`` is ``(organization_id) WHERE archived_at IS NULL``. The unique
``uq_spending_category_name_live`` is ``(organization_id, name)`` with the same condition, so it serves every
live-rows lookup by organization, and ``ix_spending_categories_organization_id`` (``spcatorgix261230``) serves
the ones that include archived rows and the ``ON DELETE CASCADE`` from ``organizations``. Measured on Postgres 18
at 300k rows (20k organizations): the live list, the live count and the generic plan asyncpg's prepared
statements use all move to ``uq_spending_category_name_live`` with the same buffers (3 index + 12 heap) and time;
the other queries never used the dropped index. Every insert and update no longer maintains a third index.

DROP INDEX takes an ACCESS EXCLUSIVE lock on the table for an instant; ``lock_timeout`` makes the migration fail
rather than queue behind a long-running transaction and hold up every read and write behind it. The downgrade
rebuilds the index (a SHARE lock: writes wait while it builds, reads don't; milliseconds at this table's size).
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "spcatlivedrop261230"
down_revision: str | None = "spcatorgix261230"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INDEX = "ix_spending_category_org_live"
TABLE = "spending_categories"


def upgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.drop_index(INDEX, table_name=TABLE)


def downgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.create_index(INDEX, TABLE, ["organization_id"], postgresql_where=sa.text("archived_at IS NULL"))
