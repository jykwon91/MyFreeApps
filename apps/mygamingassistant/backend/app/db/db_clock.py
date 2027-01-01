"""The database server's clock, for timestamps that are written and judged in SQL."""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import ColumnElement, DateTime, func


def db_clock() -> ColumnElement[datetime]:
    """The database server's current time, read when the statement runs.

    Leases are written and judged on this one clock, never a worker's: a worker
    whose clock runs fast would hold a lease it renewed into the future (no one
    could take over its dead work), and one running slow would take a live
    lease. ``clock_timestamp()``, not ``now()``: ``now()`` is the start of the
    transaction, which a long-lived session reads long before it writes.
    """
    return func.clock_timestamp(type_=DateTime(timezone=True))
