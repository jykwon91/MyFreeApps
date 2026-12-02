"""Personal transactions are never filed under a property.

Personal spending is not rental finance. Re-scoping a row or filing it by a
payee rule clears its property in the application; this makes the database
hold the same rule (``chk_txn_personal_no_property``), next to
``chk_txn_personal_not_tax``.

The constraint is added validated, so the upgrade first counts the rows that
would violate it (soft-deleted ones included) and stops if there are any. Such
rows are never nulled automatically: a property on a personal row is data
someone chose, so the operator inspects them and decides.

Downgrade drops the constraint.

Revision ID: persnoprop261201
Revises: cerrsignedout261201
Create Date: 2026-12-01
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "persnoprop261201"
down_revision = "cerrsignedout261201"
branch_labels = None
depends_on = None

_COUNT_VIOLATIONS = sa.text(
    "SELECT count(*) FROM transactions "
    "WHERE transaction_scope = 'personal' AND property_id IS NOT NULL"
)


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        # Give up rather than queue behind a long transaction on the table.
        op.execute("SET LOCAL lock_timeout = '5s'")
    violations = bind.execute(_COUNT_VIOLATIONS).scalar_one()
    if violations:
        raise RuntimeError(
            f"{violations} transaction(s) (soft-deleted included) are personal "
            "but have a property_id, so chk_txn_personal_no_property cannot be "
            "added. Inspect them (transaction_scope = 'personal' AND property_id "
            "IS NOT NULL) and decide per row whether the scope or the property "
            "is wrong; this migration never clears them automatically."
        )
    op.create_check_constraint(
        "chk_txn_personal_no_property",
        "transactions",
        "transaction_scope <> 'personal' OR property_id IS NULL",
    )


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '5s'")
    op.drop_constraint("chk_txn_personal_no_property", "transactions", type_="check")
