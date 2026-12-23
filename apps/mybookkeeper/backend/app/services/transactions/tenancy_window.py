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


def _live_leases(applicant: Applicant) -> list[SignedLease]:
    return [lease for lease in applicant.signed_leases if lease.deleted_at is None]


def _tenancy_start(applicant: Applicant) -> _dt.date | None:
    starts = [lease.starts_on for lease in _live_leases(applicant) if lease.starts_on is not None]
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


def tenants_with_lease_covering(applicants: Sequence[Applicant], on: _dt.date) -> list[Applicant]:
    """Tie-breaker: applicants holding a lease whose term plus grace covers ``on``."""
    return [a for a in applicants if any(_lease_covers(lease, on) for lease in _live_leases(a))]
