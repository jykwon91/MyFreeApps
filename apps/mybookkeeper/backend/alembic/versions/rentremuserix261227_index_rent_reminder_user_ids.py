"""Index the user_id of rent reminder plans and sends

Revision ID: rentremuserix261227
Revises: rcptbackoff261221
Create Date: 2026-12-27 00:00:00.000000

Both tables reference ``users`` with ``ON DELETE CASCADE`` on ``user_id`` and had no index on it, so deleting an
account made Postgres read the whole of each table to find that user's rows, once per table. A reminder plan or
send is one row per tenant (plans) or per text/email sent (sends), and the sends are never pruned, so that read
only grows.

This is a plain CREATE INDEX, not CONCURRENTLY: alembic runs each upgrade in a transaction, where CONCURRENTLY
can't run, and no MyBookkeeper migration uses it. It takes a SHARE lock, so inserts, updates and deletes on the
table wait while it builds; reads don't. A single-column index over a table this size builds in well under a
second, and ``lock_timeout`` makes the migration fail rather than queue behind a long-running transaction and
hold up every write behind it.
"""
from collections.abc import Sequence

from alembic import op

revision: str = "rentremuserix261227"
down_revision: str | None = "rcptbackoff261221"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_INDEXES = (
    ("ix_rent_reminder_plans_user_id", "rent_reminder_plans"),
    ("ix_rent_reminder_sends_user_id", "rent_reminder_sends"),
)


def _set_lock_timeout() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '5s'")


def upgrade() -> None:
    _set_lock_timeout()
    for name, table in _INDEXES:
        op.create_index(name, table, ["user_id"])


def downgrade() -> None:
    _set_lock_timeout()
    for name, table in _INDEXES:
        op.drop_index(name, table_name=table)
