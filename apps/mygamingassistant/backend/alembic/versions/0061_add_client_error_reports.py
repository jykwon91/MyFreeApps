"""Add client_error_reports: errors the phone app and the website report

Revision ID: 0061
Revises: 0060
Create Date: 2026-12-01

One row per error a phone or the website reported (platform_shared's
``POST /errors``). ``user_id`` is NULL for reports sent signed out, or
signed in with a token the server refused; when set it cascades from "user",
so deleting an account deletes the reports tied to it. Reports kept as signed
out are deleted only by retention: rows older than 30 days are deleted a
batch at a time as new reports arrive, and at startup. Purely additive: the
table starts empty, and nothing existing changes.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0061"
down_revision: str | None = "0060"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        # The users foreign key takes a lock on "user"; give up rather than queue behind a long transaction.
        op.execute("SET LOCAL lock_timeout = '5s'")
    op.create_table(
        "client_error_reports",
        sa.Column(
            "id", postgresql.UUID(as_uuid=True), primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "user_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("user.id", ondelete="CASCADE"), nullable=True,
        ),
        sa.Column("platform", sa.String(10), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("app_version", sa.String(32), nullable=True),
        sa.Column("screen", sa.String(200), nullable=True),
        sa.Column("error_code", sa.String(64), nullable=True),
        sa.Column(
            "tags", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'"),
        ),
        sa.Column("message", sa.String(1000), nullable=False),
        sa.Column("stack", sa.Text(), nullable=True),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint(
            "platform IN ('ios', 'android', 'web')", name="ck_client_error_reports_platform",
        ),
        sa.CheckConstraint(
            "kind IN ('fatal', 'uncaught', 'unhandled_rejection', 'handled')",
            name="ck_client_error_reports_kind",
        ),
    )
    op.create_index("ix_client_error_reports_user_id", "client_error_reports", ["user_id"])
    op.create_index("ix_client_error_reports_created_at", "client_error_reports", ["created_at"])
    op.create_index(
        "ix_client_error_reports_error_code_created_at",
        "client_error_reports",
        ["error_code", "created_at"],
        postgresql_where=sa.text("error_code IS NOT NULL"),
    )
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
    op.drop_index("ix_client_error_reports_error_code_created_at", table_name="client_error_reports")
    op.drop_index("ix_client_error_reports_created_at", table_name="client_error_reports")
    op.drop_index("ix_client_error_reports_user_id", table_name="client_error_reports")
    op.drop_table("client_error_reports")
