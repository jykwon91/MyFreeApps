"""SQL predicate for "is this applicant's contract still in force?"."""
import datetime as _dt

from sqlalchemy import desc, func, or_, select

from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease


def contract_in_force_predicate(today: _dt.date):
    """SQL twin of ``not is_ended``'s lease half: is the contract still in force?

    In force when there is no dated lease, the latest ``ends_on`` is today or
    later, or the newest-created non-deleted lease has no ``ends_on`` (a move
    to month-to-month is open-ended, whatever an older fixed term said).
    """
    live_leases = (
        SignedLease.applicant_id == Applicant.id,
        SignedLease.deleted_at.is_(None),
    )
    latest_ends_on = (
        select(func.max(SignedLease.ends_on)).where(*live_leases)
        .correlate(Applicant).scalar_subquery()
    )
    newest_ends_on = (
        select(SignedLease.ends_on).where(*live_leases)
        .order_by(desc(SignedLease.created_at), desc(SignedLease.id)).limit(1)
        .correlate(Applicant).scalar_subquery()
    )
    return or_(
        latest_ends_on.is_(None), latest_ends_on >= today, newest_ends_on.is_(None),
    )
