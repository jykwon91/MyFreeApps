"""Decide which lease a rent receipt belongs to and what period it covers.

Split out of ``receipt_service`` (file-size no-growth policy) so the lease
lookup and the period defaulting live together — they answer one question
and share the same lease row.
"""
from __future__ import annotations

import datetime as _dt
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.leases.signed_lease import SignedLease
from app.repositories.leases import signed_lease_repo
from app.repositories.rent import rent_schedule_repo
from app.services.leases.receipt_formatting import clamp_period_to_term, default_period
from app.services.rent.rent_period_math import paid_cycle_bounds


async def _resolve_lease(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    applicant_id: uuid.UUID,
    txn_date: _dt.date,
) -> SignedLease | None:
    """Pick the lease a payment on ``txn_date`` belongs to.

    Prefers the lease whose term actually contains the payment date, so a
    payment made under a parent lease is not attributed to the successor
    that replaced it. Falls back to the tenant's most recent lease when no
    term covers the date — that is the pre-existing behaviour and still the
    best guess for open-ended or off-term payments.
    """
    covering = await signed_lease_repo.get_covering_date(
        db,
        user_id=user_id,
        organization_id=organization_id,
        applicant_id=applicant_id,
        on_date=txn_date,
    )
    if covering is not None:
        return covering

    leases = await signed_lease_repo.list_for_tenant(
        db,
        user_id=user_id,
        organization_id=organization_id,
        applicant_id=applicant_id,
        include_deleted=False,
        limit=1,
    )
    return leases[0] if leases else None


def _lease_id(lease: SignedLease | None) -> uuid.UUID | None:
    return lease.id if lease is not None else None


async def _rent_cycle(
    db: AsyncSession,
    *,
    organization_id: uuid.UUID,
    applicant_id: uuid.UUID,
    txn_date: _dt.date,
    term_end: _dt.date | None,
) -> tuple[_dt.date, _dt.date] | None:
    """The tenant's weekly or biweekly rent period for this payment, if any."""
    schedules = await rent_schedule_repo.list_for_applicant(
        db, organization_id=organization_id, applicant_id=applicant_id,
    )
    # No lease days after the payment means it can't be rent paid ahead.
    count_eve = term_end is None or txn_date < term_end
    # Newest first: on the eve of a changeover the incoming terms win.
    for schedule in reversed(schedules):
        bounds = paid_cycle_bounds(
            schedule.start_date, schedule.cadence, txn_date, schedule.end_date,
            count_eve=count_eve,
        )
        if bounds is not None:
            return bounds
    return None


async def resolve_lease_and_period(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    applicant_id: uuid.UUID,
    txn_date: _dt.date,
    period_start_date: _dt.date | None = None,
    period_end_date: _dt.date | None = None,
) -> tuple[uuid.UUID | None, _dt.date, _dt.date]:
    """Return ``(signed_lease_id, period_start, period_end)`` for a receipt.

    An explicit period from the caller always wins — the host may
    deliberately issue a receipt for a range that does not match the lease.
    Otherwise a tenant on a weekly or biweekly rent schedule gets that
    schedule's period, and everyone else the calendar month of the payment,
    clipped to the lease term so a move-in or move-out month reports the
    days actually under lease rather than the whole month.
    """
    lease = await _resolve_lease(
        db,
        user_id=user_id,
        organization_id=organization_id,
        applicant_id=applicant_id,
        txn_date=txn_date,
    )

    if period_start_date and period_end_date:
        return _lease_id(lease), period_start_date, period_end_date

    # A successor lease starting tomorrow means there are lease days ahead.
    ahead = await signed_lease_repo.get_covering_date(
        db,
        user_id=user_id,
        organization_id=organization_id,
        applicant_id=applicant_id,
        on_date=txn_date + _dt.timedelta(days=1),
    )
    cycle = await _rent_cycle(
        db,
        organization_id=organization_id,
        applicant_id=applicant_id,
        txn_date=txn_date,
        term_end=(ahead or lease).ends_on if (ahead or lease) else None,
    )
    # The receipt belongs to the lease the period falls under, which for rent
    # paid on the eve of a successor lease is the successor.
    if cycle is not None and cycle[0] > txn_date and ahead is not None:
        lease = ahead
    start, end = cycle or default_period(txn_date)
    if lease is not None:
        start, end = clamp_period_to_term(
            start,
            end,
            term_start=lease.starts_on,
            term_end=lease.ends_on,
        )
    return _lease_id(lease), start, end
