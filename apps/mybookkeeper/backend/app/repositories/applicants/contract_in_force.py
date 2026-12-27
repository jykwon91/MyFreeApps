"""SQL predicate for "is this applicant's contract still in force?"."""
import datetime as _dt

from sqlalchemy import ColumnElement, and_, case, desc, exists, func, or_, select
from sqlalchemy.orm import aliased

from app.core.lease_enums import (
    LEASE_ENDED_STATUSES,
    LEASE_EXECUTED_STATUSES,
    LEASE_RUNNING_STATUSES,
)
from app.core.utc_date import utc_date
from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease


def contract_in_force_predicate(today: _dt.date) -> ColumnElement[bool]:
    """SQL twin of ``Applicant.contract_end``'s open-ended rule.

    In force when no counted lease has an end, the latest end is today or later,
    or the latest executed lease is still running with no ``ends_on`` (a move to
    month-to-month). Counted leases are the executed ones, or all live leases when
    the tenant has no executed lease. Executed leases decide (a draft renewal never moves a tenancy) unless
    the tenant has none, when their other leases date it. A lease's end is
    ``lease_term_end.effective_end``: ``ends_on``, or the UTC day the host ended it when that is earlier. "Latest" is
    ``lease_recency``'s order: newest ``starts_on`` (none last), then ``created_at``, then id.
    """
    live_leases = (
        SignedLease.applicant_id == Applicant.id,
        SignedLease.deleted_at.is_(None),
    )
    ended_on = utc_date(SignedLease.ended_at)
    effective_end = case(
        (and_(SignedLease.status.in_(LEASE_ENDED_STATUSES), SignedLease.ended_at.isnot(None)), case(
            (SignedLease.ends_on.is_(None), ended_on),
            (SignedLease.ends_on < ended_on, SignedLease.ends_on),
            else_=ended_on,
        )),
        else_=SignedLease.ends_on,
    )
    signed = aliased(SignedLease)
    has_executed_lease = exists().where(
        signed.applicant_id == Applicant.id, signed.deleted_at.is_(None), signed.status.in_(LEASE_EXECUTED_STATUSES),
    ).correlate(Applicant)
    # Executed leases decide; a tenant with none is dated by the leases they have (``tenancy_end``).
    latest_ends_on = (
        select(func.max(effective_end))
        .where(*live_leases, or_(SignedLease.status.in_(LEASE_EXECUTED_STATUSES), ~has_executed_lease))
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
