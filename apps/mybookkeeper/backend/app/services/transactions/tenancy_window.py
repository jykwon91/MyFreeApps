"""Pure test of whether a tenant could have been paying rent on a given date.

Auto-attribution asks "was this applicant a tenant on the payment's date?", not
"are they a tenant today": a bank sync pulls years of history, and a late final
payment can arrive after move-out. A lease's ``ends_on`` never disqualifies
(holdover tenants keep paying); only the host ending the tenancy does, and then
only after a grace period. ``ends_on`` is used solely to break a tie between
same-named tenants.
"""
import datetime as _dt
from collections.abc import Sequence

from app.core.tenancy_window_constants import POST_END_GRACE_DAYS, PRE_START_GRACE_DAYS
from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease

_PRE = _dt.timedelta(days=PRE_START_GRACE_DAYS)
_POST = _dt.timedelta(days=POST_END_GRACE_DAYS)


# ``Applicant.signed_leases`` already excludes soft-deleted leases.


def _tenancy_start(applicant: Applicant) -> _dt.date | None:
    starts = [lease.starts_on for lease in applicant.signed_leases if lease.starts_on is not None]
    if applicant.contract_start is not None:
        starts.append(applicant.contract_start)
    return min(starts) if starts else None


def is_tenant_on(applicant: Applicant, on: _dt.date) -> bool:
    """True when a payment dated ``on`` can be this applicant's rent."""
    start = _tenancy_start(applicant)
    if start is not None and on < start - _PRE:
        return False
    ended_at = applicant.tenant_ended_at
    return ended_at is None or on <= ended_at.date() + _POST


def tenants_on(applicants: Sequence[Applicant], on: _dt.date) -> list[Applicant]:
    return [a for a in applicants if is_tenant_on(a, on)]


def _lease_covers(lease: SignedLease, on: _dt.date) -> bool:
    if lease.starts_on is not None and on < lease.starts_on - _PRE:
        return False
    return lease.ends_on is None or on <= lease.ends_on + _POST


def _started_by(lease: SignedLease, on: _dt.date) -> bool:
    return lease.starts_on is not None and lease.starts_on <= on


def _property_lease_rank(lease: SignedLease, on: _dt.date) -> int:
    """0 term holds ``on``; 1 holds it only within grace; 2 started before it; 3 the rest."""
    starts, ends = lease.starts_on, lease.ends_on
    if (starts is None or starts <= on) and (ends is None or on <= ends):
        return 0
    if _lease_covers(lease, on):
        return 1
    return 2 if _started_by(lease, on) else 3


def leases_for_date(leases: Sequence[SignedLease], on: _dt.date) -> list[SignedLease]:
    """Order a tenant's leases by how well each explains a payment dated ``on``.

    Leases whose term holds the date come first, then those that hold it only
    within the grace windows, then the nearest lease that started before the
    date, then the rest. Inside a group the latest start wins (an open start
    last), then the newest-created lease, then id, so the order is deterministic.
    """
    def key(lease: SignedLease) -> tuple:
        starts = lease.starts_on
        return (
            _property_lease_rank(lease, on),
            starts is None,
            -(starts.toordinal() if starts is not None else 0),
            -lease.created_at.timestamp() if lease.created_at is not None else 0.0,
            str(lease.id),
        )

    return sorted(leases, key=key)


def tenants_with_lease_covering(applicants: Sequence[Applicant], on: _dt.date) -> list[Applicant]:
    """Tie-breaker: applicants holding a lease whose term plus grace covers ``on``."""
    return [a for a in applicants if any(_lease_covers(lease, on) for lease in a.signed_leases)]
