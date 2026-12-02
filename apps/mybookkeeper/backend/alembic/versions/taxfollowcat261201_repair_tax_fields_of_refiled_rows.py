"""Repair the tax fields of rows whose category changed without them following it.

``tax_relevant`` and ``schedule_e_line`` are derived from a row's category. A
bank row arrives ``uncategorized`` (not tax-relevant, no line); when a person
filed it under a real category in the editor, or a payee rule did, the category
moved but ``tax_relevant`` stayed off, and often so did the line, so the
approved expense dropped out of the Schedule E totals (which sum only
tax-relevant rows that have a line). The application now re-derives both on
every category change (``core.category_tax_derivation``); this brings the rows
already refiled that way into line.

What it repairs: a live row whose category is on record as changed after the
row was created, that is the audit log holds an UPDATE of its ``category``, or
of its ``transaction_scope`` away from ``personal`` (leaving personal refiles
the tax fields too). A row with no such entry still has the tax fields it was
created with, by a document reading, a bank import or the person who entered
it, and is left alone however it was edited since.

- ``tax_relevant`` false becomes true, where the category reaches a tax form:
  not uncategorized, a transfer, loan principal or a deposit, and for a rental
  row on a home the owner lives in (primary residence, second home) only
  mortgage interest and property taxes, as the extraction prompt reads them. A
  business row there (a home office, supplies) counts, on Schedule C.
- A missing ``schedule_e_line`` becomes the category's own line, on rental rows
  only (business rows are reported on Schedule C).

What it leaves alone:

- Deleted rows, personal rows and transfers (``chk_txn_personal_not_tax`` and
  ``chk_txn_transfer_not_tax`` hold the last two off).
- ``tax_relevant`` a person turned off after the row's latest category change:
  an audited change of it to ``False`` with no category change on record more
  than two seconds after it. One edit stamps its fields a moment apart in no
  set order, so a category change and an explicit ``False`` in the same edit
  count as the person's choice, whichever was stamped first.
- A line that is set, even one that doesn't match the category: it may be the
  person's choice. (Nobody can clear a line through the API, so a missing line
  is never a choice.)

A ``False`` written within two seconds of the row moving to personal or to a
transfer is that move's side effect, not a person's choice. Moving back out
re-derives the field in the application today, but the audit trail cannot
show whether a move back did: the window keeps such a row from passing for one
a person turned off. ``changed_by`` doesn't tell them apart: workers write
under the user they act for.

A merge survivor whose category came from its other copy is repaired by
deriving its fields like any other refiled row, not by copying the other
copy's: nothing in the database links a survivor to the row it absorbed.

Every value it changes gets an ``audit_logs`` UPDATE row in the same
transaction, with ``changed_by`` = ``migration:taxfollowcat261201`` and the old
and new values written the way the audit listener writes them, so the trail
shows exactly what changed. Each UPDATE carries its whole selection in its
WHERE clause, so a row is changed only if it still qualifies at that moment,
and the audit rows are built from what the UPDATE returned.

Where an approved, tax-relevant row changed (either field), the unfiled tax
returns of its workspace and tax year are flagged ``needs_recompute``, the flag
the editor sets. Nothing recomputes on read: the return shows a badge until the
person recomputes it or the next document extraction does. Filed returns are
never touched. It is idempotent (a second run finds nothing) and prints what it
changed. ``updated_at`` is left alone: this corrects derived values, it is not
an edit.

The downgrade does nothing: turning the fields back off would reintroduce the
bug, and the audit rows record what was changed. The category lists are copies
as of this revision, so later changes to the application's never change what
this migration does.

Revision ID: taxfollowcat261201
Revises: splitconsist261201
Create Date: 2026-12-01
"""
from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import datetime, timedelta, timezone

import sqlalchemy as sa
from alembic import op

revision = "taxfollowcat261201"
down_revision = "splitconsist261201"
branch_labels = None
depends_on = None

AUDIT_ACTOR = "migration:taxfollowcat261201"
_COUNTED_STATUS = "approved"
_SIDE_EFFECT_WINDOW = timedelta(seconds=2)

# Categories with a Schedule E line, as of this revision.
_LINE_BY_CATEGORY: dict[str, str] = {
    "rental_revenue": "line_3_rents_received",
    "cleaning_fee_revenue": "line_3_rents_received",
    "advertising": "line_5_advertising",
    "travel": "line_6_auto_travel",
    "cleaning_expense": "line_7_cleaning_maintenance",
    "maintenance": "line_7_cleaning_maintenance",
    "management_fee": "line_8_commissions",
    "channel_fee": "line_8_commissions",
    "insurance": "line_9_insurance",
    "legal_professional": "line_10_legal_professional",
    "mortgage_interest": "line_12_mortgage_interest",
    "contract_work": "line_14_repairs",
    "taxes": "line_16_taxes",
    "utilities": "line_17_utilities",
    "furnishings": "line_19_other",
    "other_expense": "line_19_other",
}
# Never on a tax form (NOT_TAX_RELEVANT_CATEGORIES as of this revision).
_NEVER_TAX_RELEVANT = ("uncategorized", "transfer", "mortgage_principal", "security_deposit")
# The only expenses a home the owner lives in deducts (its Schedule A lines).
_HOME_DEDUCTIBLE = ("mortgage_interest", "taxes")
_HOME_CLASSIFICATIONS = ("PRIMARY_RESIDENCE", "SECOND_HOME")

_TRANSACTIONS = sa.table(
    "transactions",
    sa.column("id", sa.Uuid()),
    sa.column("organization_id", sa.Uuid()),
    sa.column("tax_year", sa.Integer()),
    sa.column("property_id", sa.Uuid()),
    sa.column("category", sa.String()),
    sa.column("status", sa.String()),
    sa.column("tax_relevant", sa.Boolean()),
    sa.column("schedule_e_line", sa.String()),
    sa.column("transaction_scope", sa.String()),
    sa.column("transaction_type", sa.String()),
    sa.column("deleted_at", sa.DateTime(timezone=True)),
)
_PROPERTIES = sa.table(
    "properties",
    sa.column("id", sa.Uuid()),
    sa.column("classification", sa.String()),
)
_AUDIT_LOGS = sa.table(
    "audit_logs",
    sa.column("table_name", sa.String()),
    sa.column("record_id", sa.String()),
    sa.column("operation", sa.String()),
    sa.column("field_name", sa.String()),
    sa.column("old_value", sa.Text()),
    sa.column("new_value", sa.Text()),
    sa.column("changed_by", sa.String()),
    sa.column("changed_at", sa.DateTime(timezone=True)),
)
_TAX_RETURNS = sa.table(
    "tax_returns",
    sa.column("organization_id", sa.Uuid()),
    sa.column("tax_year", sa.Integer()),
    sa.column("status", sa.String()),
    sa.column("needs_recompute", sa.Boolean()),
)
_RETURNED = (
    _TRANSACTIONS.c.id,
    _TRANSACTIONS.c.organization_id,
    _TRANSACTIONS.c.tax_year,
    _TRANSACTIONS.c.status,
    _TRANSACTIONS.c.tax_relevant,
    _TRANSACTIONS.c.schedule_e_line,
)


def _entry_of_row(entry: sa.TableClause, dialect: str) -> sa.ColumnElement[bool]:
    """``entry`` is an audited UPDATE of the transaction being repaired.

    Postgres matches ``record_id`` (the id as text) on ``ix_audit_table_record``.
    SQLite, where the test schema keeps a UUID as 32 hex digits, compares
    without the dashes.
    """
    t = _TRANSACTIONS
    same_row = (
        entry.c.record_id == sa.cast(t.c.id, sa.Text) if dialect == "postgresql"
        else sa.func.replace(entry.c.record_id, "-", "") == t.c.id
    )
    return sa.and_(entry.c.table_name == "transactions", same_row, entry.c.operation == "UPDATE")


def _refiles(entry: sa.TableClause) -> sa.ColumnElement[bool]:
    """The entry changed the category, or moved the row out of personal."""
    return sa.or_(
        entry.c.field_name == "category",
        sa.and_(entry.c.field_name == "transaction_scope", entry.c.old_value == "personal"),
    )


def _within_window(
    at: sa.ColumnElement[datetime], of: sa.ColumnElement[datetime], dialect: str,
) -> sa.ColumnElement[bool]:
    """``at`` is no more than the window before or after ``of``: the same edit."""
    if dialect == "postgresql":
        window = sa.literal(_SIDE_EFFECT_WINDOW, sa.Interval())
        return at.between(of - window, of + window)
    seconds_apart = sa.func.abs(sa.func.julianday(at) - sa.func.julianday(of)) * 86400
    return seconds_apart <= _SIDE_EFFECT_WINDOW.total_seconds()


def _after_window(
    at: sa.ColumnElement[datetime], of: sa.ColumnElement[datetime], dialect: str,
) -> sa.ColumnElement[bool]:
    """``at`` is more than the window after ``of``: a later edit."""
    if dialect == "postgresql":
        return at > of + sa.literal(_SIDE_EFFECT_WINDOW, sa.Interval())
    seconds_after = (sa.func.julianday(at) - sa.func.julianday(of)) * 86400
    return seconds_after > _SIDE_EFFECT_WINDOW.total_seconds()


def _exists(*conditions: sa.ColumnElement[bool], outer: tuple[sa.TableClause, ...] = ()) -> sa.Exists:
    """EXISTS correlated to the transaction being updated (and ``outer``), at any depth.

    Left to itself SQLAlchemy correlates only to the immediately enclosing
    query, and a nested EXISTS would cross-join ``transactions`` instead.
    """
    return sa.exists().where(*conditions).correlate(_TRANSACTIONS, *outer)


def _selections(
    dialect: str, organization_id: uuid.UUID | None,
) -> tuple[sa.ColumnElement[bool], sa.ColumnElement[bool]]:
    """The rows whose ``tax_relevant``, and whose ``schedule_e_line``, are repaired."""
    t = _TRANSACTIONS
    refile = _AUDIT_LOGS.alias("refile")
    category_changed = _exists(_entry_of_row(refile, dialect), _refiles(refile))
    repairable = [
        t.c.deleted_at.is_(None),
        t.c.transaction_scope != "personal",
        t.c.transaction_type != "transfer",
        t.c.category.notin_(_NEVER_TAX_RELEVANT),
        category_changed,
    ]
    if organization_id is not None:
        repairable.append(t.c.organization_id == organization_id)

    turned_off = _AUDIT_LOGS.alias("turned_off")
    side_effect = _AUDIT_LOGS.alias("side_effect")
    later = _AUDIT_LOGS.alias("later_refile")
    moved_to_personal_or_transfer = _exists(
        _entry_of_row(side_effect, dialect),
        sa.or_(
            sa.and_(side_effect.c.field_name == "transaction_scope", side_effect.c.new_value == "personal"),
            sa.and_(side_effect.c.field_name == "transaction_type", side_effect.c.new_value == "transfer"),
        ),
        _within_window(side_effect.c.changed_at, turned_off.c.changed_at, dialect),
        outer=(turned_off,),
    )
    refiled_since = _exists(
        _entry_of_row(later, dialect), _refiles(later),
        _after_window(later.c.changed_at, turned_off.c.changed_at, dialect),
        outer=(turned_off,),
    )
    person_turned_it_off = _exists(
        _entry_of_row(turned_off, dialect),
        turned_off.c.field_name == "tax_relevant",
        turned_off.c.new_value == str(False),
        ~moved_to_personal_or_transfer,
        ~refiled_since,
    )
    on_a_home = _exists(
        _PROPERTIES.c.id == t.c.property_id,
        sa.cast(_PROPERTIES.c.classification, sa.String).in_(_HOME_CLASSIFICATIONS),
    )
    not_deductible_on_a_home = sa.and_(
        t.c.transaction_scope == "rental", t.c.transaction_type == "expense",
        t.c.category.notin_(_HOME_DEDUCTIBLE), on_a_home,
    )

    tax_relevant = sa.and_(
        *repairable, t.c.tax_relevant.is_(False), ~not_deductible_on_a_home, ~person_turned_it_off,
    )
    line = sa.and_(
        *repairable,
        t.c.schedule_e_line.is_(None),
        t.c.transaction_scope == "rental",
        t.c.category.in_(tuple(_LINE_BY_CATEGORY)),
    )
    return tax_relevant, line


def _audit_rows(
    rows: Sequence[sa.Row], field: str, old_value: str | None, new_value_of: str, at: datetime,
) -> list[dict[str, object]]:
    return [
        {
            "table_name": "transactions", "record_id": str(row.id), "operation": "UPDATE",
            "field_name": field, "old_value": old_value, "new_value": str(getattr(row, new_value_of)),
            "changed_by": AUDIT_ACTOR, "changed_at": at,
        }
        for row in rows
    ]


def repair_tax_fields(bind: sa.Connection, *, organization_id: uuid.UUID | None = None) -> None:
    """Run the repair on ``bind``'s transaction.

    ``organization_id`` limits it to one workspace (the Postgres test passes
    its own, so it never touches another test's rows); the upgrade repairs all.
    """
    dialect = bind.dialect.name
    if dialect == "postgresql":
        # Give up rather than queue behind a long transaction on a row.
        bind.exec_driver_sql("SET LOCAL lock_timeout = '5s'")
    tax_relevant, line = _selections(dialect, organization_id)
    t = _TRANSACTIONS

    tax_fixed = bind.execute(
        sa.update(t).where(tax_relevant).values(tax_relevant=True).returning(*_RETURNED)
    ).all()
    line_fixed = bind.execute(
        sa.update(t).where(line).values(schedule_e_line=sa.case(_LINE_BY_CATEGORY, value=t.c.category))
        .returning(*_RETURNED)
    ).all()

    now = datetime.now(timezone.utc)
    trail = [
        *_audit_rows(tax_fixed, "tax_relevant", str(False), "tax_relevant", now),
        *_audit_rows(line_fixed, "schedule_e_line", None, "schedule_e_line", now),
    ]
    if trail:
        bind.execute(sa.insert(_AUDIT_LOGS), trail)

    counted_years = sorted(
        {
            (row.organization_id, row.tax_year) for row in (*tax_fixed, *line_fixed)
            if row.tax_relevant and row.status == _COUNTED_STATUS
        },
        key=str,
    )
    flagged = 0
    if counted_years:
        flagged = bind.execute(
            sa.update(_TAX_RETURNS).where(
                sa.tuple_(_TAX_RETURNS.c.organization_id, _TAX_RETURNS.c.tax_year).in_(counted_years),
                _TAX_RETURNS.c.status != "filed",
                _TAX_RETURNS.c.needs_recompute.is_(False),
            ).values(needs_recompute=True)
        ).rowcount
    print(
        f"taxfollowcat261201: tax_relevant set on {len(tax_fixed)} row(s), schedule_e_line set on "
        f"{len(line_fixed)} row(s), {flagged} unfiled return(s) flagged for recompute"
    )


def upgrade() -> None:
    repair_tax_fields(op.get_bind())


def downgrade() -> None:
    """Nothing to undo: the old values were the bug, and audit_logs records what changed."""
