"""Which of a tenant's leases is the latest, and is it open-ended.

One rule for the SQL list (``contract_in_force``) and the Python model
(``Applicant.contract_end``): the latest executed lease is the one with the
newest ``starts_on`` (a lease with no start last), then newest ``created_at``,
then highest id. Creation order alone is wrong: a back-entered old lease is
created last and a renewal can be entered before the lease it follows.
"""
import datetime as _dt
import uuid
from collections.abc import Sequence
from typing import TYPE_CHECKING

from app.core.lease_enums import LEASE_EXECUTED_STATUSES, LEASE_RUNNING_STATUSES
from app.core.lease_term_end import effective_end

if TYPE_CHECKING:
    from app.models.leases.signed_lease import SignedLease

RecencyKey = tuple[bool, _dt.date, _dt.datetime, uuid.UUID]


def lease_recency_key(lease: "SignedLease") -> RecencyKey:
    """Sort key where the latest lease is the largest."""
    starts_on = lease.starts_on
    return (starts_on is not None, starts_on or _dt.date.min, lease.created_at, lease.id)


def latest_lease_is_open_ended(leases: Sequence["SignedLease"]) -> bool:
    """True when the latest executed lease is still running and has no ``ends_on``."""
    executed = [lease for lease in leases if lease.status in LEASE_EXECUTED_STATUSES]
    if not executed:
        return False
    latest = max(executed, key=lease_recency_key)
    return latest.ends_on is None and latest.status in LEASE_RUNNING_STATUSES


def tenancy_end(leases: Sequence["SignedLease"]) -> _dt.date | None:
    """When the tenancy ends: the latest end among the tenant's executed leases, or None.

    Only a signed lease counts while the tenant has one: a draft, generated or sent renewal the
    host never got signed says nothing about how long the tenant stays. A tenant with no executed
    lease at all (a host moved the stage by hand, or the person is still in the pipeline) is
    dated by the leases they have. A lease's end is ``effective_end`` (``ends_on``,
    or the day the host ended or terminated it, so a month-to-month lease that was ended has an end).
    None when no lease has an end, or the latest is still running with no
    ``ends_on`` (month-to-month).
    """
    executed = [lease for lease in leases if lease.status in LEASE_EXECUTED_STATUSES]
    counted = executed or list(leases)
    if latest_lease_is_open_ended(counted):
        return None
    ends = [end for lease in counted if (end := effective_end(lease)) is not None]
    return max(ends, default=None)
