"""Decide which lease a rent receipt belongs to and what period it covers.

Split out of ``receipt_service`` (file-size no-growth policy) so the lease
lookup and the period defaulting live together — they answer one question
and share the same lease row.
"""
from __future__ import annotations

import datetime as _dt
import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.leases.signed_lease import SignedLease
from app.repositories.leases import signed_lease_repo
from app.repositories.rent import rent_schedule_repo
from app.services.leases.lease_selection import lease_holding_date, leases_for_date
from app.services.leases.listing_resolution import leases_at_house
from app.services.leases.receipt_formatting import clamp_period_to_term, default_period
from app.services.rent.rent_period_math import paid_cycle_bounds

logger = logging.getLogger(__name__)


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
    property_id: uuid.UUID | None = None,
) -> tuple[uuid.UUID | None, _dt.date, _dt.date]:
    """Return ``(signed_lease_id, period_start, period_end)`` for a receipt.

    An explicit period from the caller always wins — the host may
    deliberately issue a receipt for a range that does not match the lease.
    Otherwise a tenant on a weekly or biweekly rent schedule gets that
    schedule's period, and everyone else the calendar month of the payment,
    clipped to the lease term so a move-in or move-out month reports the
    days actually under lease rather than the whole month.
    """
    all_leases = await signed_lease_repo.list_for_applicant(
        db, user_id=user_id, organization_id=organization_id, applicant_id=applicant_id,
    )
    leases = await leases_at_house(db, all_leases, organization_id, property_id)
    if all_leases and not leases:
        # The receipt keeps no lease, and a send refuses it (no_lease) until the host fixes the house or adds the lease.
        logger.warning(
            "Receipt for a payment placed at a house the tenant has no lease at: applicant=%s property=%s organization=%s",
            applicant_id, property_id, organization_id,
        )
    # The lease ``lease_selection`` picks for the date: the one the payment is
    # filed under (property, receipt address), else the nearest, else the earliest.
    lease = next(iter(leases_for_date(leases, txn_date)), None)

    if period_start_date and period_end_date:
        return _lease_id(lease), period_start_date, period_end_date

    # A successor lease starting tomorrow means there are lease days ahead.
    ahead = lease_holding_date(leases, txn_date + _dt.timedelta(days=1))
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
