"""Add sms_consents: submissions of the public text sign-up page

Revision ID: smsconsent261130
Revises: wmunlocknet261129
Create Date: 2026-11-30

One row per submission of ``/sms-signup``: the name and mobile number
(encrypted), whether the box was ticked, and the exact consent wording and its
version, with the submitter's IP and browser. Append-only. No foreign keys:
the rows belong to MyBookkeeper's texting number, not to a workspace, so
creating the table locks nothing else. Purely additive: the table starts
empty, and nothing existing changes.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "smsconsent261130"
down_revision: str | None = "wmunlocknet261129"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "sms_consents",
        sa.Column(
            "id", postgresql.UUID(as_uuid=True), primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        # PII, stored as TEXT and encrypted application-side via EncryptedString.
        sa.Column("signup_name", sa.Text(), nullable=False),
        sa.Column("signup_phone", sa.Text(), nullable=False),
        sa.Column("consented", sa.Boolean(), nullable=False),
        sa.Column("consent_version", sa.String(32), nullable=False),
        sa.Column("consent_text", sa.Text(), nullable=False),
        sa.Column("client_ip", postgresql.INET(), nullable=True),
        sa.Column("user_agent", sa.String(500), nullable=True),
        sa.Column("key_version", sa.SmallInteger(), nullable=False, server_default="1"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_sms_consents_created_at", "sms_consents", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_sms_consents_created_at", table_name="sms_consents")
    op.drop_table("sms_consents")
