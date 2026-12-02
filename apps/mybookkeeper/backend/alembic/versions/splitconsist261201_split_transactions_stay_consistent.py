"""The database refuses an inconsistent split transaction.

A split transaction has no property of its own, is never personal or a
transfer, has two or more shares, and its shares add up to its amount. The
application keeps that true (``row_invariants``); this makes the database hold
it too, so a writer that forgets cannot leave a row whose per-property totals
are wrong.

It is two deferred constraint triggers sharing one function, because the rule
spans two tables and a plain CHECK cannot see the other one. They are
``DEFERRABLE INITIALLY DEFERRED``: the check runs at commit, once a whole
unit of work (a merge that clears the property, then moves the shares) has
settled, never between its statements. A live transaction with shares that
breaks the rule fails the commit with SQLSTATE 23514 (check_violation).

The trigger on ``transaction_property_splits`` looks the parent up and does
nothing when it is gone, so deleting a transaction (which cascades to its
shares) never trips it. Soft-deleted transactions are not checked. A share
moved to another transaction checks both its old and its new parent. The
parent row is read ``FOR NO KEY UPDATE``, so two commits touching the same
split transaction are checked one after the other, each against the other's
result, never both against stale data.

The upgrade first counts live split transactions that already break the rule
and stops if there are any. Such rows are never repaired automatically: which
of the property, the scope or the shares is right is for the operator to
decide per row.

PostgreSQL only: SQLite has no constraint triggers, so the test database
keeps the application-level guarantee. Downgrade drops both triggers and the
function.

Revision ID: splitconsist261201
Revises: persnoprop261201
Create Date: 2026-12-01
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "splitconsist261201"
down_revision = "persnoprop261201"
branch_labels = None
depends_on = None

_FUNCTION = "check_split_transaction_consistent"
_TXN_TRIGGER = "trg_txn_split_consistent"
_SPLIT_TRIGGER = "trg_txn_split_shares_consistent"

_COUNT_VIOLATIONS = sa.text(
    """
    SELECT count(*) FROM transactions t
    WHERE t.deleted_at IS NULL
      AND EXISTS (SELECT 1 FROM transaction_property_splits s WHERE s.transaction_id = t.id)
      AND (
        t.property_id IS NOT NULL
        OR t.transaction_scope = 'personal'
        OR t.transaction_type = 'transfer'
        OR (SELECT count(*) FROM transaction_property_splits s WHERE s.transaction_id = t.id) < 2
        OR (SELECT sum(s.amount) FROM transaction_property_splits s WHERE s.transaction_id = t.id) <> t.amount
      )
    """
)

_CREATE_FUNCTION = f"""
CREATE OR REPLACE FUNCTION {_FUNCTION}() RETURNS trigger AS $body$
DECLARE
    txn_ids uuid[];
    txn_id uuid;
    txn record;
    share_count integer;
    share_total numeric;
BEGIN
    -- A share moved to another transaction changes both parents, so both are
    -- checked. Sorted, so two sessions locking the same pair never deadlock.
    IF TG_TABLE_NAME = 'transactions' THEN
        txn_ids := ARRAY[NEW.id];
    ELSIF TG_OP = 'DELETE' THEN
        txn_ids := ARRAY[OLD.transaction_id];
    ELSIF TG_OP = 'UPDATE' THEN
        txn_ids := ARRAY(
            SELECT id FROM unnest(ARRAY[OLD.transaction_id, NEW.transaction_id]) AS id GROUP BY id ORDER BY id
        );
    ELSE
        txn_ids := ARRAY[NEW.transaction_id];
    END IF;

    FOREACH txn_id IN ARRAY txn_ids LOOP
        -- The parent row stays locked until commit, so a concurrent commit that
        -- changes it (its amount, its property) is seen here or waits for this one.
        SELECT property_id, transaction_scope, transaction_type, amount, deleted_at
          INTO txn FROM transactions WHERE id = txn_id FOR NO KEY UPDATE;
        IF NOT FOUND OR txn.deleted_at IS NOT NULL THEN
            CONTINUE;
        END IF;

        SELECT count(*), COALESCE(sum(amount), 0) INTO share_count, share_total
          FROM transaction_property_splits WHERE transaction_id = txn_id;
        IF share_count = 0 THEN
            CONTINUE;
        END IF;

        IF txn.property_id IS NOT NULL THEN
            RAISE EXCEPTION 'split transaction % has a property_id beside its shares', txn_id
                USING ERRCODE = 'check_violation';
        END IF;
        IF txn.transaction_scope = 'personal' THEN
            RAISE EXCEPTION 'personal transaction % cannot be split across properties', txn_id
                USING ERRCODE = 'check_violation';
        END IF;
        IF txn.transaction_type = 'transfer' THEN
            RAISE EXCEPTION 'transfer % cannot be split across properties', txn_id
                USING ERRCODE = 'check_violation';
        END IF;
        IF share_count < 2 THEN
            RAISE EXCEPTION 'split transaction % has fewer than two shares', txn_id
                USING ERRCODE = 'check_violation';
        END IF;
        IF share_total <> txn.amount THEN
            RAISE EXCEPTION 'split transaction % has shares adding up to % instead of %',
                txn_id, share_total, txn.amount
                USING ERRCODE = 'check_violation';
        END IF;
    END LOOP;
    RETURN NULL;
END;
$body$ LANGUAGE plpgsql
"""

_CREATE_TXN_TRIGGER = f"""
CREATE CONSTRAINT TRIGGER {_TXN_TRIGGER}
AFTER INSERT OR UPDATE OF property_id, transaction_scope, transaction_type, amount, deleted_at
ON transactions
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION {_FUNCTION}()
"""

_CREATE_SPLIT_TRIGGER = f"""
CREATE CONSTRAINT TRIGGER {_SPLIT_TRIGGER}
AFTER INSERT OR UPDATE OR DELETE
ON transaction_property_splits
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION {_FUNCTION}()
"""


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    # Give up rather than queue behind a long transaction on either table.
    op.execute("SET LOCAL lock_timeout = '5s'")
    # Writers wait while the rows are counted and the triggers are added, so a
    # row cannot become inconsistent between the count and the triggers existing.
    op.execute("LOCK TABLE transactions, transaction_property_splits IN SHARE ROW EXCLUSIVE MODE")
    violations = bind.execute(_COUNT_VIOLATIONS).scalar_one()
    if violations:
        raise RuntimeError(
            f"{violations} live split transaction(s) already break the split rule "
            "(a property_id beside shares, personal, a transfer, fewer than two "
            "shares, or shares that do not add up to the amount), so the "
            "consistency triggers cannot be added. Inspect them and decide per "
            "row which side is right; this migration never repairs them."
        )
    op.execute(_CREATE_FUNCTION)
    op.execute(_CREATE_TXN_TRIGGER)
    op.execute(_CREATE_SPLIT_TRIGGER)


def downgrade() -> None:
    if op.get_bind().dialect.name != "postgresql":
        return
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.execute(f"DROP TRIGGER IF EXISTS {_SPLIT_TRIGGER} ON transaction_property_splits")
    op.execute(f"DROP TRIGGER IF EXISTS {_TXN_TRIGGER} ON transactions")
    op.execute(f"DROP FUNCTION IF EXISTS {_FUNCTION}()")
