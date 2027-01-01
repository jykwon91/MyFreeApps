"""Repository for ``signed_leases``."""
from __future__ import annotations

import datetime as _dt
import uuid
from typing import Any

from platform_shared.repositories.audited_writes import update_rows
from sqlalchemy import delete, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.models.leases.signed_lease import SignedLease


async def create(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    applicant_id: uuid.UUID,
    listing_id: uuid.UUID | None,
    values: dict[str, Any],
    starts_on: _dt.date | None,
    ends_on: _dt.date | None,
    status: str = "draft",
    kind: str = "generated",
    parent_lease_id: uuid.UUID | None = None,
    property_id: uuid.UUID | None = None,
) -> SignedLease:
    """Insert a signed_leases row.

    ``parent_lease_id`` may be set when the new lease is a successor to
    an existing lease (rent change, term change, etc.). The repository
    does NOT validate that the parent exists or belongs to the same
    tenant — that's a service-layer responsibility so the route can
    return a clean 422/404 before the insert.
    """
    lease = SignedLease(
        user_id=user_id,
        organization_id=organization_id,
        applicant_id=applicant_id,
        listing_id=listing_id,
        property_id=property_id,
        values=values,
        starts_on=starts_on,
        ends_on=ends_on,
        status=status,
        kind=kind,
        parent_lease_id=parent_lease_id,
    )
    db.add(lease)
    await db.flush()
    return lease


async def find_successor(
    db: AsyncSession,
    *,
    parent_lease_id: uuid.UUID,
) -> SignedLease | None:
    """Return the live successor lease for a given parent, if any.

    A lease has at most one successor at a time; the schema doesn't
    enforce it, but the service layer rejects creation when one already
    exists. Returns ``None`` when the parent has no successor (or its
    successor was soft-deleted).
    """
    result = await db.execute(
        select(SignedLease)
        .where(
            SignedLease.parent_lease_id == parent_lease_id,
            SignedLease.deleted_at.is_(None),
        )
        .order_by(desc(SignedLease.created_at))
        .limit(1)
    )
    return result.scalar_one_or_none()


async def list_replaced_with_successor_starting_on_or_before(
    db: AsyncSession,
    *,
    cutoff: _dt.date,
) -> list[tuple[SignedLease, SignedLease]]:
    """Return ``(parent, successor)`` for live signed/active parents whose
    live successor's ``starts_on`` <= cutoff.

    Used by the lease hand-over job, which still checks each successor's
    ``starts_on`` against the host's local date. Tenancy-agnostic — the
    scheduler runs across all users.
    """
    successor = aliased(SignedLease)
    result = await db.execute(
        select(SignedLease, successor)
        .join(successor, successor.parent_lease_id == SignedLease.id)
        .where(
            SignedLease.deleted_at.is_(None),
            SignedLease.status.in_(("signed", "active")),
            successor.deleted_at.is_(None),
            successor.starts_on.is_not(None),
            successor.starts_on <= cutoff,
        )
    )
    return [(parent, child) for parent, child in result.all()]


async def get(
    db: AsyncSession,
    *,
    lease_id: uuid.UUID,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    include_deleted: bool = False,
    for_update: bool = False,
) -> SignedLease | None:
    stmt = select(SignedLease).where(
        SignedLease.id == lease_id,
        SignedLease.user_id == user_id,
        SignedLease.organization_id == organization_id,
    )
    if not include_deleted:
        stmt = stmt.where(SignedLease.deleted_at.is_(None))
    if for_update:
        stmt = stmt.with_for_update()
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def list_for_applicant(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    applicant_id: uuid.UUID,
) -> list[SignedLease]:
    """Every non-deleted lease of one applicant, in no particular order.

    Callers pick among them by date (``lease_selection``), so none is cut off.
    """
    result = await db.execute(
        select(SignedLease).where(
            SignedLease.user_id == user_id,
            SignedLease.organization_id == organization_id,
            SignedLease.applicant_id == applicant_id,
            SignedLease.deleted_at.is_(None),
        )
    )
    return list(result.scalars().all())


async def list_live_for_applicant(
    db: AsyncSession, *, organization_id: uuid.UUID, applicant_id: uuid.UUID,
) -> list[SignedLease]:
    """Every non-deleted lease of one applicant whoever created it: the set ``Applicant.signed_leases`` holds."""
    result = await db.execute(
        select(SignedLease).where(
            SignedLease.organization_id == organization_id,
            SignedLease.applicant_id == applicant_id,
            SignedLease.deleted_at.is_(None),
        )
    )
    return list(result.scalars().all())


async def list_for_tenant(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    applicant_id: uuid.UUID | None = None,
    listing_id: uuid.UUID | None = None,
    status: str | None = None,
    statuses: tuple[str, ...] | None = None,
    starts_after: _dt.date | None = None,
    starts_before: _dt.date | None = None,
    include_deleted: bool = False,
    soonest_end_first: bool = False,
    limit: int = 50,
    offset: int = 0,
) -> list[SignedLease]:
    stmt = select(SignedLease).where(
        SignedLease.user_id == user_id,
        SignedLease.organization_id == organization_id,
    )
    if not include_deleted:
        stmt = stmt.where(SignedLease.deleted_at.is_(None))
    if applicant_id is not None:
        stmt = stmt.where(SignedLease.applicant_id == applicant_id)
    if listing_id is not None:
        stmt = stmt.where(SignedLease.listing_id == listing_id)
    if status is not None:
        stmt = stmt.where(SignedLease.status == status)
    if statuses is not None:
        stmt = stmt.where(SignedLease.status.in_(statuses))
    if starts_after is not None:
        stmt = stmt.where(SignedLease.starts_on >= starts_after)
    if starts_before is not None:
        stmt = stmt.where(SignedLease.starts_on <= starts_before)
    # id breaks ties: rows sharing a date would otherwise repeat or go missing
    # between pages.
    order = (
        (SignedLease.ends_on.asc().nulls_last(), SignedLease.id)
        if soonest_end_first
        else (desc(SignedLease.created_at), desc(SignedLease.id))
    )
    stmt = stmt.order_by(*order).limit(limit).offset(offset)
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def count_for_tenant(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    applicant_id: uuid.UUID | None = None,
    listing_id: uuid.UUID | None = None,
    status: str | None = None,
    statuses: tuple[str, ...] | None = None,
    starts_after: _dt.date | None = None,
    starts_before: _dt.date | None = None,
    include_deleted: bool = False,
) -> int:
    stmt = select(func.count()).select_from(SignedLease).where(
        SignedLease.user_id == user_id,
        SignedLease.organization_id == organization_id,
    )
    if not include_deleted:
        stmt = stmt.where(SignedLease.deleted_at.is_(None))
    if applicant_id is not None:
        stmt = stmt.where(SignedLease.applicant_id == applicant_id)
    if listing_id is not None:
        stmt = stmt.where(SignedLease.listing_id == listing_id)
    if status is not None:
        stmt = stmt.where(SignedLease.status == status)
    if statuses is not None:
        stmt = stmt.where(SignedLease.status.in_(statuses))
    if starts_after is not None:
        stmt = stmt.where(SignedLease.starts_on >= starts_after)
    if starts_before is not None:
        stmt = stmt.where(SignedLease.starts_on <= starts_before)
    result = await db.execute(stmt)
    return int(result.scalar_one())


async def update_lease(
    db: AsyncSession,
    *,
    lease_id: uuid.UUID,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    fields: dict[str, Any],
) -> SignedLease | None:
    lease = await get(
        db,
        lease_id=lease_id,
        user_id=user_id,
        organization_id=organization_id,
    )
    if lease is None:
        return None
    for key, value in fields.items():
        setattr(lease, key, value)
    await db.flush()
    return lease


async def restore_last_emailed_if_unchanged(
    db: AsyncSession,
    *,
    lease_id: uuid.UUID,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    expected: _dt.datetime,
    restore_to: _dt.datetime | None,
) -> None:
    """Put ``last_emailed_to_tenant_at`` back only if no later email has stamped it since."""
    await update_rows(
        db,
        SignedLease,
        SignedLease.id == lease_id,
        SignedLease.user_id == user_id,
        SignedLease.organization_id == organization_id,
        SignedLease.last_emailed_to_tenant_at == expected,
        values={"last_emailed_to_tenant_at": restore_to},
    )


async def soft_delete(
    db: AsyncSession,
    *,
    lease_id: uuid.UUID,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> bool:
    return bool(await update_rows(
        db,
        SignedLease,
        SignedLease.id == lease_id,
        SignedLease.user_id == user_id,
        SignedLease.organization_id == organization_id,
        SignedLease.deleted_at.is_(None),
        values={"deleted_at": _dt.datetime.now(_dt.timezone.utc)},
    ))


async def hard_delete_by_id(
    db: AsyncSession,
    *,
    lease_id: uuid.UUID,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> bool:
    """Hard-delete a lease owned by (organization_id, user_id), soft-deleted or
    not. Returns whether a row was deleted. Test cleanup only — production
    deletes are soft. Attachments, term versions and template links cascade.
    """
    result = await db.execute(
        delete(SignedLease).where(
            SignedLease.id == lease_id,
            SignedLease.user_id == user_id,
            SignedLease.organization_id == organization_id,
        )
    )
    return (result.rowcount or 0) > 0


async def hard_delete_for_organization(db: AsyncSession, organization_id: uuid.UUID) -> None:
    """For deleting a workspace or an account. Everywhere else a lease is soft-deleted."""
    await db.execute(delete(SignedLease).where(SignedLease.organization_id == organization_id))
