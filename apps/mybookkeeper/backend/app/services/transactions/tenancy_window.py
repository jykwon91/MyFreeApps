"""Pure test of whether a tenant could have been paying rent on a given date.

Auto-attribution asks "was this applicant a tenant on the payment's date?", not
"are they a tenant today": a bank sync pulls years of history, and a late final
payment can arrive after move-out. A lease's ``ends_on`` does not disqualify a tenant
(holdover tenants keep paying), but a payment dated past it plus the grace period, for a
tenant the host never ended, is only proposed for review (``is_lapsed_on``), never
auto-attributed. The host ending the tenancy disqualifies after the same grace period.
``ends_on`` also breaks a tie between same-named tenants.
"""
import datetime as _dt
from collections.abc import Sequence

from app.core.tenancy_window_constants import POST_END_GRACE, PRE_START_GRACE
from app.models.applicants.applicant import Applicant
from app.services.leases.lease_selection import lease_covers


# ``Applicant.signed_leases`` already excludes soft-deleted leases.


def _tenancy_start(applicant: Applicant) -> _dt.date | None:
    starts = [lease.starts_on for lease in applicant.signed_leases if lease.starts_on is not None]
    if applicant.contract_start is not None:
        starts.append(applicant.contract_start)
    return min(starts) if starts else None


def is_tenant_on(applicant: Applicant, on: _dt.date) -> bool:
    """True when a payment dated ``on`` can be this applicant's rent."""
    start = _tenancy_start(applicant)
    if start is not None and on < start - PRE_START_GRACE:
        return False
    ended_at = applicant.tenant_ended_at
    return ended_at is None or on <= ended_at.date() + POST_END_GRACE


def is_lapsed_on(applicant: Applicant, on: _dt.date) -> bool:
    """True when the lease ran out more than the grace period before ``on`` and the host never ended the tenancy.

    Such a tenant may still be paying (a holdover), so the payment is proposed to the host,
    not attributed on its own. Needs ``signed_leases`` loaded, as the roster loads it.
    """
    end = applicant.contract_end
    return applicant.tenant_ended_at is None and end is not None and on > end + POST_END_GRACE


def tenants_on(applicants: Sequence[Applicant], on: _dt.date) -> list[Applicant]:
    return [a for a in applicants if is_tenant_on(a, on)]


def tenants_with_lease_covering(applicants: Sequence[Applicant], on: _dt.date) -> list[Applicant]:
    """Tie-breaker: applicants holding a lease whose term plus grace covers ``on``."""
    return [a for a in applicants if any(lease_covers(lease, on) for lease in a.signed_leases)]
