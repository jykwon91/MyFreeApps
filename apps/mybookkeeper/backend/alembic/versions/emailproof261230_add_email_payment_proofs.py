"""Add email_payment_proofs: what each item read from an email says was billed or paid

The bank transaction is to become the source of truth, with email as proof of it.
This table captures that proof as emails are read. Nothing reads it yet, and how
emails are booked does not change. Whether a proof is matched is not stored: it
follows from the ``transaction_documents`` links of its document.

Purely additive: a new, empty table.

Revision ID: emailproof261230
Revises: spcatlivedrop261230
Create Date: 2026-12-30
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "emailproof261230"
down_revision: str | None = "spcatlivedrop261230"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TABLE = "email_payment_proofs"


def _reference(name: str, target: str, *, ondelete: str, nullable: bool) -> sa.Column:
    return sa.Column(
        name, postgresql.UUID(as_uuid=True), sa.ForeignKey(target, ondelete=ondelete), nullable=nullable,
    )


def _timestamp(name: str) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())


def upgrade() -> None:
    op.create_table(
        _TABLE,
        sa.Column(
            "id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False,
            server_default=sa.text("gen_random_uuid()"),
        ),
        _reference("organization_id", "organizations.id", ondelete="CASCADE", nullable=False),
        _reference("user_id", "users.id", ondelete="CASCADE", nullable=False),
        _reference("document_id", "documents.id", ondelete="CASCADE", nullable=True),
        _reference("extraction_id", "extractions.id", ondelete="SET NULL", nullable=True),
        _reference("duplicate_of_transaction_id", "transactions.id", ondelete="SET NULL", nullable=True),
        sa.Column("email_message_id", sa.String(255), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("transaction_date", sa.Date(), nullable=False),
        sa.Column("direction", sa.String(10), nullable=False),
        sa.Column("proof_kind", sa.String(10), nullable=False),
        sa.Column("vendor", sa.String(255), nullable=True),
        sa.Column("payer_name", sa.String(255), nullable=True),
        sa.Column("payer_handle", sa.String(255), nullable=True),
        sa.Column("sender_domain", sa.String(255), nullable=True),
        sa.Column("category", sa.String(50), nullable=False),
        _reference("property_id", "properties.id", ondelete="SET NULL", nullable=True),
        sa.Column("usage_quantity", sa.Numeric(12, 3), nullable=True),
        sa.Column("usage_unit", sa.String(10), nullable=True),
        sa.Column("service_period_start", sa.Date(), nullable=True),
        sa.Column("service_period_end", sa.Date(), nullable=True),
        sa.Column("dismissed_at", sa.DateTime(timezone=True), nullable=True),
        _timestamp("created_at"),
        _timestamp("updated_at"),
        sa.UniqueConstraint("document_id", name="uq_email_payment_proofs_document_id"),
        sa.CheckConstraint("amount > 0", name="chk_email_payment_proofs_amount_positive"),
        sa.CheckConstraint(
            "direction IN ('income', 'expense', 'transfer')", name="chk_email_payment_proofs_direction",
        ),
        sa.CheckConstraint("proof_kind IN ('bill', 'payment')", name="chk_email_payment_proofs_kind"),
        sa.CheckConstraint(
            "usage_unit IS NULL OR usage_unit IN ('ccf', 'gallon', 'kgal', 'kwh', 'mcf', 'therm')",
            name="chk_email_payment_proofs_usage_unit",
        ),
        sa.CheckConstraint(
            "(usage_quantity IS NULL) = (usage_unit IS NULL)", name="chk_email_payment_proofs_usage_paired",
        ),
        sa.CheckConstraint(
            "usage_quantity IS NULL OR usage_quantity >= 0", name="chk_email_payment_proofs_usage_non_negative",
        ),
        sa.CheckConstraint(
            "(service_period_start IS NULL) = (service_period_end IS NULL)",
            name="chk_email_payment_proofs_service_period_paired",
        ),
        sa.CheckConstraint(
            "service_period_start IS NULL OR service_period_end >= service_period_start",
            name="chk_email_payment_proofs_service_period_order",
        ),
    )
    op.create_index("ix_email_payment_proofs_org_date", _TABLE, ["organization_id", "transaction_date"])
    op.create_index("ix_email_payment_proofs_user_id", _TABLE, ["user_id"])
    op.create_index("ix_email_payment_proofs_extraction_id", _TABLE, ["extraction_id"])
    op.create_index("ix_email_payment_proofs_property_id", _TABLE, ["property_id"])
    op.create_index(
        "ix_email_payment_proofs_duplicate_of_transaction_id", _TABLE, ["duplicate_of_transaction_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_email_payment_proofs_duplicate_of_transaction_id", table_name=_TABLE)
    op.drop_index("ix_email_payment_proofs_property_id", table_name=_TABLE)
    op.drop_index("ix_email_payment_proofs_extraction_id", table_name=_TABLE)
    op.drop_index("ix_email_payment_proofs_user_id", table_name=_TABLE)
    op.drop_index("ix_email_payment_proofs_org_date", table_name=_TABLE)
    op.drop_table(_TABLE)
