"""Index tutor sessions by last update

Revision ID: 0011
Revises: 0010
Create Date: 2026-12-20

The transcript-retention purge reads
``WHERE updated_at < cutoff ORDER BY updated_at, id LIMIT 500`` across every
user. Only the per-user ``(user_id, created_at)`` index existed, so each batch
scanned and sorted the whole table. ``(updated_at, id)`` serves the filter and
the order, so a batch reads only the rows it deletes.

A plain CREATE INDEX, not CONCURRENTLY: alembic runs each upgrade in a
transaction, where CONCURRENTLY can't run, and no migration here uses it.
Writes to tutor_session wait while the index builds (the table is small);
reads don't.
"""
from collections.abc import Sequence

from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        # Give up rather than queue behind a long transaction on the table.
        op.execute("SET LOCAL lock_timeout = '5s'")
    op.create_index("ix_tutor_session_updated_at_id", "tutor_session", ["updated_at", "id"])


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '5s'")
    op.drop_index("ix_tutor_session_updated_at_id", table_name="tutor_session")
