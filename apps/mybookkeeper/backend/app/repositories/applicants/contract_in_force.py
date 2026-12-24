"""SQL predicate for "is this applicant's contract still in force?"."""
import datetime as _dt

from sqlalchemy import ColumnElement, and_, case, desc, func, or_, select

from app.core.lease_enums import LEASE_EXECUTED_STATUSES, LEASE_RUNNING_STATUSES
from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease


def contract_in_force_predicate(today: _dt.date) -> ColumnElement[bool]:
    """SQL twin of ``Applicant.contract_end``'s open-ended rule.

    In force when there is no dated lease, the latest ``ends_on`` is today or
    later, or the latest executed lease is still running with no ``ends_on`` (a
    move to month-to-month). "Latest" is ``lease_recency``'s order: newest
    ``starts_on`` (none last), then ``created_at``, then id.
    """
    live_leases = (
        SignedLease.applicant_id == Applicant.id,
        SignedLease.deleted_at.is_(None),
    )
    latest_ends_on = (
        select(func.max(SignedLease.ends_on)).where(*live_leases)
        .correlate(Applicant).scalar_subquery()
    )
    latest_is_open_ended = (
        select(case((and_(
            SignedLease.ends_on.is_(None), SignedLease.status.in_(LEASE_RUNNING_STATUSES),
        ), 1), else_=0))
        .where(*live_leases, SignedLease.status.in_(LEASE_EXECUTED_STATUSES))
        .order_by(
            SignedLease.starts_on.desc().nulls_last(),
            desc(SignedLease.created_at), desc(SignedLease.id),
        )
        .limit(1).correlate(Applicant).scalar_subquery()
    )
    return or_(latest_ends_on.is_(None), latest_ends_on >= today, latest_is_open_ended == 1)
