"""Personal transactions are never filed under a property.

Personal spending is not rental finance. The app already clears a personal
row's property when it is re-scoped or filed by a payee rule; this makes the
database hold the same rule (``chk_txn_personal_no_property``), next to
``chk_txn_personal_not_tax``.

Added validated: production was checked read-only on 2026-12-01 (3033 personal
rows, none with a property, none split), so no row violates it.

Downgrade drops the constraint.

Revision ID: persnoprop261201
Revises: cerrsignedout261201
Create Date: 2026-12-01
"""
from __future__ import annotations

from alembic import op

revision = "persnoprop261201"
down_revision = "cerrsignedout261201"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_check_constraint(
        "chk_txn_personal_no_property",
        "transactions",
        "transaction_scope <> 'personal' OR property_id IS NULL",
    )


def downgrade() -> None:
    op.drop_constraint("chk_txn_personal_no_property", "transactions", type_="check")
