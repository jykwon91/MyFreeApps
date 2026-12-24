"""Pick the lease that explains a payment, by the payment's date.

One rule for everything filed from a payment: the property the rent is booked
under, the address on its receipt and the lease and period the receipt names.
"""
import datetime as _dt
from collections.abc import Sequence

from app.core.lease_enums import LEASE_EXECUTED_STATUSES, LEASE_STATUS_GROUPS
from app.core.lease_recency import lease_recency_key
from app.core.tenancy_window_constants import POST_END_GRACE, PRE_START_GRACE
from app.models.leases.signed_lease import SignedLease

LEASE_ENDED_STATUSES = LEASE_STATUS_GROUPS["ended"]

_TIER_TERM, _TIER_GRACE, _TIER_BEFORE, _TIER_AFTER = range(4)

TierKey = tuple[bool, int, int]


def effective_end(lease: SignedLease) -> _dt.date | None:
    """When the lease's term stops: ``ends_on``, or earlier if the host ended it.

    Ending or terminating a lease keeps its original ``ends_on`` and only stamps
    ``ended_at``, so an early move out must not leave the old lease holding dates
    until its original end. An expired lease marked ended afterwards keeps ``ends_on``.
    """
    ended_on = lease.ended_at.date() if lease.ended_at is not None else None
    if ended_on is None or lease.status not in LEASE_ENDED_STATUSES:
        return lease.ends_on
    return ended_on if lease.ends_on is None else min(lease.ends_on, ended_on)


def lease_covers(lease: SignedLease, on: _dt.date) -> bool:
    """True when ``on`` is inside the lease's term plus the grace windows."""
    if lease.starts_on is not None and on < lease.starts_on - PRE_START_GRACE:
        return False
    end = effective_end(lease)
    return end is None or on <= end + POST_END_GRACE


def lease_term_holds(lease: SignedLease, on: _dt.date) -> bool:
    """True when ``on`` is inside the lease's own term (an open bound holds)."""
    end = effective_end(lease)
    return (lease.starts_on is None or lease.starts_on <= on) and (end is None or on <= end)


def _tier(lease: SignedLease, on: _dt.date) -> int:
    if lease_term_holds(lease, on):
        return _TIER_TERM
    if lease_covers(lease, on):
        return _TIER_GRACE
    if lease.starts_on is None or lease.starts_on <= on:
        return _TIER_BEFORE
    return _TIER_AFTER


def _order_key(lease: SignedLease, on: _dt.date) -> TierKey:
    tier = _tier(lease, on)
    # A date before every lease goes to the earliest-starting one.
    earliest_first = lease.starts_on.toordinal() if tier == _TIER_AFTER and lease.starts_on else 0
    return (lease.status not in LEASE_EXECUTED_STATUSES, tier, earliest_first)


def leases_for_date(leases: Sequence[SignedLease], on: _dt.date) -> list[SignedLease]:
    """Order a tenant's leases by how well each explains a payment dated ``on``.

    Unsigned leases (draft, generated, sent) never outrank a signed one. Within
    that: a lease whose term holds the date, then one holding it only within the
    grace windows, then the nearest lease started before it, then, for a date
    before every lease, the earliest-starting one. Ties go to the latest lease
    (``lease_recency``), so the order is deterministic.
    """
    latest_first = sorted(leases, key=lease_recency_key, reverse=True)
    return sorted(latest_first, key=lambda lease: _order_key(lease, on))


def lease_holding_date(leases: Sequence[SignedLease], on: _dt.date) -> SignedLease | None:
    """The best signed lease whose own term holds ``on``, or ``None``."""
    best = next(iter(leases_for_date(leases, on)), None)
    held = best is not None and best.status in LEASE_EXECUTED_STATUSES and lease_term_holds(best, on)
    return best if held else None
