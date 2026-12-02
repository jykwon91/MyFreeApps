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

When each trigger fires:

- ``transactions``: only on an UPDATE that really changes the property, scope,
  type, amount or deleted_at of a live row (a restore counts). Not on INSERT:
  the shares' foreign key is immediate, so a share cannot exist before its
  parent, and the share's own insert fires the share trigger.
- ``transaction_property_splits``: on INSERT, DELETE, and an UPDATE of
  ``transaction_id`` or ``amount`` only. Not on a ``property_id`` update:
  deleting a property sets its shares' ``property_id`` to NULL, and checking
  every parent of those shares at commit would make that delete wait on (and
  deadlock with) every other writer of those transactions, for a change that
  cannot break the rule.

The share trigger reads its parent ``FOR NO KEY UPDATE``, held until commit, so
two commits that touch the same split transaction are checked one after the
other, each against the other's result, never both against stale data. The
transactions trigger takes no lock: its row is already locked by the update
that fired it. A share moved to another transaction checks both its old and its
new parent; the ids are sorted, but that orders the locks only within one
event. Across sessions, safety rests on every writer of a transaction's shares
locking the transaction row first (``lock_live_transaction(s)``, which the
property-split endpoints, a PATCH edit, a merge and a personal-transfer mark
use; the Plaid sync's ``lock_live_by_plaid_ids``; a payee rule's refile; and
``property_split_repo.replace_shares``). Rows taken in one call are locked in
id order. A writer that locks in several steps is not ordered across them, so
each writer takes all its transaction rows in one call: a personal-transfer
mark locks the marked row and the other matching rows in one id-ordered batch,
before it touches the sender row.

The trigger on ``transaction_property_splits`` looks the parent up and does
nothing when it is gone, so deleting a transaction (which cascades to its
shares) never trips it. Soft-deleted transactions are not checked.

The upgrade first looks for live split transactions that already break the
rule and stops, naming up to 20 of them, if there are any. Such rows are never
repaired automatically: which of the property, the scope or the shares is right
is for the operator to decide per row. It locks both tables against writes
while it looks and while it adds the triggers.

The function pins its ``search_path``, so a schema earlier on a caller's path
cannot shadow the tables it reads.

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

_REPORTED_VIOLATIONS = 20

# Driven from the shares: only transactions that have some can break the rule.
# Every condition the function enforces is here.
_VIOLATING_TRANSACTIONS = """
    FROM transactions t
    JOIN (
        SELECT transaction_id, count(*) AS share_count, sum(amount) AS share_total
        FROM transaction_property_splits
        GROUP BY transaction_id
    ) s ON s.transaction_id = t.id
    WHERE t.deleted_at IS NULL
      AND (
        t.property_id IS NOT NULL
        OR t.transaction_scope = 'personal'
        OR t.transaction_type = 'transfer'
        OR s.share_count < 2
        OR s.share_total <> t.amount
      )
"""
_COUNT_VIOLATIONS = sa.text(f"SELECT count(*) {_VIOLATING_TRANSACTIONS}")
_LIST_VIOLATIONS = sa.text(
    f"SELECT t.id {_VIOLATING_TRANSACTIONS} ORDER BY t.id LIMIT {_REPORTED_VIOLATIONS}"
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
    IF TG_TABLE_NAME = 'transactions' THEN
        txn_ids := ARRAY[NEW.id];
    ELSIF TG_OP = 'DELETE' THEN
        txn_ids := ARRAY[OLD.transaction_id];
    ELSIF TG_OP = 'UPDATE' THEN
        -- A share moved to another transaction changes both parents.
        txn_ids := ARRAY(
            SELECT id FROM unnest(ARRAY[OLD.transaction_id, NEW.transaction_id]) AS id GROUP BY id ORDER BY id
        );
    ELSE
        txn_ids := ARRAY[NEW.transaction_id];
    END IF;

    FOREACH txn_id IN ARRAY txn_ids LOOP
        IF TG_TABLE_NAME = 'transactions' THEN
            -- Its row is locked by the update that fired this, so there is
            -- nothing to lock: most rows have no shares and are done here.
            SELECT count(*), COALESCE(sum(amount), 0) INTO share_count, share_total
              FROM transaction_property_splits WHERE transaction_id = txn_id;
            IF share_count = 0 THEN
                CONTINUE;
            END IF;
            SELECT property_id, transaction_scope, transaction_type, amount, deleted_at
              INTO txn FROM transactions WHERE id = txn_id;
        ELSE
            -- Held until commit: a concurrent commit that changes the parent
            -- is seen here, or waits for this one.
            SELECT property_id, transaction_scope, transaction_type, amount, deleted_at
              INTO txn FROM transactions WHERE id = txn_id FOR NO KEY UPDATE;
        END IF;
        IF NOT FOUND OR txn.deleted_at IS NOT NULL THEN
            CONTINUE;
        END IF;

        IF TG_TABLE_NAME <> 'transactions' THEN
            SELECT count(*), COALESCE(sum(amount), 0) INTO share_count, share_total
              FROM transaction_property_splits WHERE transaction_id = txn_id;
            IF share_count = 0 THEN
                CONTINUE;
            END IF;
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
$body$ LANGUAGE plpgsql SET search_path = public, pg_catalog
"""

_CREATE_TXN_TRIGGER = f"""
CREATE CONSTRAINT TRIGGER {_TXN_TRIGGER}
AFTER UPDATE OF property_id, transaction_scope, transaction_type, amount, deleted_at
ON transactions
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
WHEN (
    NEW.deleted_at IS NULL
    AND (
        OLD.property_id IS DISTINCT FROM NEW.property_id
        OR OLD.transaction_scope IS DISTINCT FROM NEW.transaction_scope
        OR OLD.transaction_type IS DISTINCT FROM NEW.transaction_type
        OR OLD.amount IS DISTINCT FROM NEW.amount
        OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at
    )
)
EXECUTE FUNCTION {_FUNCTION}()
"""

_CREATE_SPLIT_TRIGGER = f"""
CREATE CONSTRAINT TRIGGER {_SPLIT_TRIGGER}
AFTER INSERT OR DELETE OR UPDATE OF transaction_id, amount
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
    # Writers wait while the rows are looked at and the triggers are added, so a
    # row cannot become inconsistent between the check and the triggers existing.
    op.execute("LOCK TABLE transactions, transaction_property_splits IN SHARE ROW EXCLUSIVE MODE")
    violations = bind.execute(_COUNT_VIOLATIONS).scalar_one()
    if violations:
        ids = ", ".join(str(row[0]) for row in bind.execute(_LIST_VIOLATIONS))
        raise RuntimeError(
            f"{violations} live split transaction(s) already break the split rule "
            "(a property_id beside shares, personal, a transfer, fewer than two "
            "shares, or shares that do not add up to the amount), so the "
            "consistency triggers cannot be added. Inspect them and decide per "
            "row which side is right; this migration never repairs them. "
            f"Up to {_REPORTED_VIOLATIONS} of them: {ids}"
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
