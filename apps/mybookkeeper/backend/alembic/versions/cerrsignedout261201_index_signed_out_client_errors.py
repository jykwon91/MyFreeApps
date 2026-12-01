"""Index signed-out client error reports by age

Revision ID: cerrsignedout261201
Revises: smsconsent261130
Create Date: 2026-12-01

At the signed-out ceiling, ``POST /errors`` deletes the oldest signed-out
reports to make room (platform_shared's ``client_error_report_service``):
``WHERE user_id IS NULL ORDER BY created_at LIMIT n``. With only the full
``created_at`` index, that walks past every signed-in report older than the
oldest signed-out one, so its cost grew with the signed-in rows. This partial
index holds only the signed-out reports, oldest first. It also serves the
signed-out hourly count (``user_id IS NULL AND created_at >= since``); the
count against the ceiling reads the ``user_id`` index, which holds NULLs.

A plain CREATE INDEX, not CONCURRENTLY: alembic runs each upgrade in a
transaction, where CONCURRENTLY can't run, and no migration here uses it.
Writes to client_error_reports wait while the index builds (the table is
small and bounded); reads don't.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "cerrsignedout261201"
down_revision: str | None = "smsconsent261130"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        # Give up rather than queue behind a long transaction on the table.
        op.execute("SET LOCAL lock_timeout = '5s'")
    op.create_index(
        "ix_client_error_reports_signed_out_created_at",
        "client_error_reports",
        ["created_at"],
        postgresql_where=sa.text("user_id IS NULL"),
    )


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '5s'")
    op.drop_index("ix_client_error_reports_signed_out_created_at", table_name="client_error_reports")
