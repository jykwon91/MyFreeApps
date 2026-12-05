"""Give open receipts of weekly and biweekly payers their rent period.

They were queued with the payment's calendar month. Only receipts still
``pending`` change; anything sending, sent or dismissed is a record.

Revision ID: weeklyrcpt261205
Revises: rentkeepover261204
Create Date: 2026-12-05
"""
from __future__ import annotations

import datetime as _dt
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "weeklyrcpt261205"
down_revision: str | None = "rentkeepover261204"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Frozen copies of the app's rules as of this revision.
_CYCLE_DAYS = {"weekly": 7, "biweekly": 14}

_OPEN_RECEIPTS = sa.text("""
    SELECT p.id AS receipt_id, t.transaction_date AS paid_on,
           s.cadence AS cadence, s.start_date AS start_date, s.end_date AS end_date,
           l.starts_on AS term_start, l.ends_on AS term_end
    FROM pending_rent_receipts p
    JOIN transactions t ON t.id = p.transaction_id
    JOIN rent_schedules s
      ON s.applicant_id = p.applicant_id AND s.organization_id = p.organization_id
    LEFT JOIN signed_leases l ON l.id = p.signed_lease_id AND l.deleted_at IS NULL
    WHERE p.status = 'pending' AND p.deleted_at IS NULL AND s.deleted_at IS NULL
      AND s.cadence IN ('weekly', 'biweekly')
    ORDER BY s.start_date DESC, s.created_at DESC
""")

_SET_PERIOD = sa.text("""
    UPDATE pending_rent_receipts
    SET period_start_date = :start, period_end_date = :end, updated_at = CURRENT_TIMESTAMP
    WHERE id = :receipt_id AND status = 'pending'
""")


def _as_date(value: object) -> _dt.date | None:
    if isinstance(value, str):
        return _dt.date.fromisoformat(value)
    return value  # type: ignore[return-value]


def _period(row: sa.RowMapping) -> tuple[_dt.date, _dt.date] | None:
    paid_on, first = _as_date(row["paid_on"]), _as_date(row["start_date"])
    last = _as_date(row["end_date"])
    days = _CYCLE_DAYS[row["cadence"]]
    term_start, term_end = _as_date(row["term_start"]), _as_date(row["term_end"])
    # A payment on the eve of a period counts for that period, while the lease runs on.
    ahead = term_end is None or paid_on < term_end
    for on in ((paid_on + _dt.timedelta(days=1), paid_on) if ahead else (paid_on,)):
        if on < first or (last is not None and on > last):
            continue
        start = first + _dt.timedelta(days=(on - first).days // days * days)
        end = start + _dt.timedelta(days=days - 1)
        if last is not None:
            end = min(end, last)
        clipped = (max(start, term_start or start), min(end, term_end or end))
        return clipped if clipped[0] <= clipped[1] else (start, end)
    return None


def upgrade() -> None:
    conn = op.get_bind()
    done: set[object] = set()
    for row in conn.execute(_OPEN_RECEIPTS).mappings().all():
        if row["receipt_id"] in done:
            continue
        period = _period(row)
        if period is None:
            continue
        conn.execute(_SET_PERIOD, {"start": period[0], "end": period[1], "receipt_id": row["receipt_id"]})
        done.add(row["receipt_id"])


def downgrade() -> None:
    # The month-long periods were wrong; there is nothing to put back.
    pass
