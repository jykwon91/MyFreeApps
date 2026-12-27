"""When a lease's term stops, as one rule for the lease choice and the tenancy's end."""
from __future__ import annotations

import datetime as _dt
from typing import TYPE_CHECKING

from app.core.lease_enums import LEASE_ENDED_STATUSES

if TYPE_CHECKING:
    from app.models.leases.signed_lease import SignedLease


def _utc_day(moment: _dt.datetime) -> _dt.date:
    """The UTC calendar day of a stored instant; SQLite hands back naive UTC values."""
    if moment.tzinfo is None:
        return moment.date()
    return moment.astimezone(_dt.UTC).date()


def effective_end(lease: SignedLease) -> _dt.date | None:
    """When the lease's term stops: ``ends_on``, or earlier if the host ended it.

    Ending or terminating a lease keeps its original ``ends_on`` and only stamps
    ``ended_at`` (the UTC day the host acted, not the day the tenant left), so a lease
    ended early stops holding dates then, while one marked ended after it had already
    expired keeps its ``ends_on``.
    """
    ended_on = _utc_day(lease.ended_at) if lease.ended_at is not None else None
    if ended_on is None or lease.status not in LEASE_ENDED_STATUSES:
        return lease.ends_on
    return ended_on if lease.ends_on is None else min(lease.ends_on, ended_on)
