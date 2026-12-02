"""Repair the tax fields of rows filed under a category without them following it.

``tax_relevant`` and ``schedule_e_line`` are derived from a row's category. A
bank row arrives ``uncategorized`` (not tax-relevant, no line); when a person
filed it under a real category in the editor, or a payee rule did it to the
vendor's other rows, the category moved but ``tax_relevant`` stayed off, and
often so did the line, so the approved expense dropped out of the Schedule E
totals (which sum only tax-relevant rows that have a line). The application now
re-derives both on every category change (``category_tax_fields``); this brings
the rows already filed that way into line.

What it repairs: live rows that are not personal and not transfers, filed under
a real category, that either a person filed (``filed_by_person_at``) or are bank
rows no document ever described (no extraction, not hand-entered), because a
bank row's two fields are always derived from its category. A document's own
``tax_relevant`` is the reading's, and a hand-entered row's is the person's, so
neither is touched unless a person has since filed it.

- ``tax_relevant`` false becomes true.
- A missing ``schedule_e_line`` becomes the category's own line, where it has one.

What it leaves alone, so no data someone chose is overwritten:

- Personal rows and transfers (``chk_txn_personal_not_tax`` and
  ``chk_txn_transfer_not_tax`` hold them off), and ``uncategorized`` rows.
- ``mortgage_principal`` and ``security_deposit``: not deductible, so a false
  ``tax_relevant`` is a reading's call and moves no total.
- A row whose audit trail shows a person setting ``tax_relevant`` to false (for
  that field) or clearing ``schedule_e_line`` (for that field): it may be a
  deliberate exclusion. Such a row is left as it is, and the person can fix it.
- A line that is set, even one that doesn't match the category: it may be the
  person's choice.

Unfiled tax returns of every workspace with a repaired approved row are flagged
``needs_recompute``, the same flag the editor sets, so the next read recomputes
their totals; filed returns are never touched. It is idempotent (a second run
finds nothing to repair) and logs what it changed. ``updated_at`` is left alone:
this corrects derived values, it is not an edit.

The downgrade does nothing: which rows were repaired is not recorded, and
turning the fields back off would reintroduce the bug. The category-to-line map
is a copy as of this revision, so later changes to the application's map never
change what this migration does.

Revision ID: taxfollowcat261201
Revises: splitconsist261201
Create Date: 2026-12-01
"""
from __future__ import annotations

import uuid
from collections import defaultdict
from collections.abc import Iterable, Iterator

import sqlalchemy as sa
from alembic import op

revision = "taxfollowcat261201"
down_revision = "splitconsist261201"
branch_labels = None
depends_on = None

_CHUNK = 500
_COUNTED_STATUS = "approved"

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
# Never repaired: nothing to derive, or not deductible.
_NOT_REPAIRED_CATEGORIES = ("uncategorized", "transfer", "mortgage_principal", "security_deposit")
_FALSE_AUDIT_VALUES = ("False", "false", "0", "f")

_TRANSACTIONS = sa.table(
    "transactions",
    sa.column("id", sa.Uuid()),
    sa.column("organization_id", sa.Uuid()),
    sa.column("category", sa.String()),
    sa.column("status", sa.String()),
    sa.column("tax_relevant", sa.Boolean()),
    sa.column("schedule_e_line", sa.String()),
    sa.column("transaction_scope", sa.String()),
    sa.column("transaction_type", sa.String()),
    sa.column("extraction_id", sa.Uuid()),
    sa.column("is_manual", sa.Boolean()),
    sa.column("filed_by_person_at", sa.DateTime(timezone=True)),
    sa.column("deleted_at", sa.DateTime(timezone=True)),
)
_AUDIT_LOGS = sa.table(
    "audit_logs",
    sa.column("table_name", sa.String()),
    sa.column("record_id", sa.String()),
    sa.column("operation", sa.String()),
    sa.column("field_name", sa.String()),
    sa.column("new_value", sa.Text()),
    sa.column("changed_by", sa.String()),
)
_TAX_RETURNS = sa.table(
    "tax_returns",
    sa.column("organization_id", sa.Uuid()),
    sa.column("status", sa.String()),
    sa.column("needs_recompute", sa.Boolean()),
)

# A row the repair may change at all, re-checked by every UPDATE so a row that
# changed since it was read (or a CHECK constraint) is never hit.
_REPAIRABLE = sa.and_(
    _TRANSACTIONS.c.deleted_at.is_(None),
    _TRANSACTIONS.c.transaction_scope != "personal",
    _TRANSACTIONS.c.transaction_type != "transfer",
    _TRANSACTIONS.c.category.notin_(_NOT_REPAIRED_CATEGORIES),
)
_FILED_BY_PERSON_OR_BANK_ROW = sa.or_(
    _TRANSACTIONS.c.filed_by_person_at.isnot(None),
    sa.and_(_TRANSACTIONS.c.extraction_id.is_(None), _TRANSACTIONS.c.is_manual.is_(False)),
)
_LINE_MISSING_AND_DERIVABLE = sa.and_(
    _TRANSACTIONS.c.schedule_e_line.is_(None),
    _TRANSACTIONS.c.category.in_(tuple(_LINE_BY_CATEGORY)),
)
_CANDIDATES = (
    sa.select(
        _TRANSACTIONS.c.id,
        _TRANSACTIONS.c.organization_id,
        _TRANSACTIONS.c.category,
        _TRANSACTIONS.c.status,
        _TRANSACTIONS.c.tax_relevant,
        _TRANSACTIONS.c.schedule_e_line,
    )
    .where(
        _REPAIRABLE,
        _FILED_BY_PERSON_OR_BANK_ROW,
        sa.or_(_TRANSACTIONS.c.tax_relevant.is_(False), _LINE_MISSING_AND_DERIVABLE),
    )
    .order_by(_TRANSACTIONS.c.id)
)

_SET_TAX_RELEVANT_OF = (
    sa.update(_TRANSACTIONS)
    .where(
        _REPAIRABLE,
        _TRANSACTIONS.c.tax_relevant.is_(False),
        _TRANSACTIONS.c.id.in_(sa.bindparam("ids", expanding=True)),
    )
    .values(tax_relevant=True)
)
_SET_LINE_OF = (
    sa.update(_TRANSACTIONS)
    .where(
        _REPAIRABLE,
        _TRANSACTIONS.c.schedule_e_line.is_(None),
        _TRANSACTIONS.c.id.in_(sa.bindparam("ids", expanding=True)),
    )
    .values(schedule_e_line=sa.bindparam("line"))
)
_FLAG_UNFILED_RETURNS = (
    sa.update(_TAX_RETURNS)
    .where(
        _TAX_RETURNS.c.organization_id.in_(sa.bindparam("organization_ids", expanding=True)),
        _TAX_RETURNS.c.status != "filed",
        _TAX_RETURNS.c.needs_recompute.is_(False),
    )
    .values(needs_recompute=True)
)


def _audited_ids(bind: sa.Connection, field: str, new_value_condition: sa.ColumnElement[bool]) -> set[str]:
    """Rows a person is on record as having set ``field`` to the 'off' value."""
    rows = bind.execute(
        sa.select(_AUDIT_LOGS.c.record_id).distinct().where(
            _AUDIT_LOGS.c.table_name == "transactions",
            _AUDIT_LOGS.c.operation == "UPDATE",
            _AUDIT_LOGS.c.field_name == field,
            _AUDIT_LOGS.c.changed_by.isnot(None),
            new_value_condition,
        )
    )
    return {record_id for (record_id,) in rows}


def _chunks(ids: list[uuid.UUID]) -> Iterator[list[uuid.UUID]]:
    for start in range(0, len(ids), _CHUNK):
        yield ids[start:start + _CHUNK]


def _repair(bind: sa.Connection, ids: Iterable[uuid.UUID], statement: sa.Update, **params: object) -> int:
    changed = 0
    for chunk in _chunks(list(ids)):
        changed += bind.execute(statement, {"ids": chunk, **params}).rowcount
    return changed


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        # Give up rather than queue behind a long transaction on a row.
        op.execute("SET LOCAL lock_timeout = '5s'")
    excluded_tax = _audited_ids(
        bind, "tax_relevant", _AUDIT_LOGS.c.new_value.in_(_FALSE_AUDIT_VALUES),
    )
    excluded_line = _audited_ids(bind, "schedule_e_line", _AUDIT_LOGS.c.new_value.is_(None))

    tax_ids: list[uuid.UUID] = []
    line_ids: dict[str, list[uuid.UUID]] = defaultdict(list)
    counted_organizations: set[uuid.UUID] = set()
    left_for_a_person = 0
    for row in bind.execute(_CANDIDATES):
        changed = False
        if not row.tax_relevant:
            if str(row.id) in excluded_tax:
                left_for_a_person += 1
            else:
                tax_ids.append(row.id)
                changed = True
        line = _LINE_BY_CATEGORY.get(row.category)
        if row.schedule_e_line is None and line is not None:
            if str(row.id) in excluded_line:
                left_for_a_person += 1
            else:
                line_ids[line].append(row.id)
                changed = True
        if changed and row.status == _COUNTED_STATUS:
            counted_organizations.add(row.organization_id)

    tax_fixed = _repair(bind, tax_ids, _SET_TAX_RELEVANT_OF)
    line_fixed = sum(_repair(bind, ids, _SET_LINE_OF, line=line) for line, ids in line_ids.items())
    flagged = 0
    if counted_organizations:
        flagged = bind.execute(
            _FLAG_UNFILED_RETURNS, {"organization_ids": sorted(counted_organizations)},
        ).rowcount
    print(
        f"taxfollowcat261201: tax_relevant set on {tax_fixed} row(s), schedule_e_line set on {line_fixed} row(s), "
        f"{flagged} unfiled return(s) flagged for recompute, {left_for_a_person} field(s) left for a person's decision"
    )


def downgrade() -> None:
    """Nothing to undo: the repaired rows are not recorded, and the old values were the bug."""
