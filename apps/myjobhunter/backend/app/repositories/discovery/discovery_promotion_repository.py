"""A discovered job's links: to its company, and to the application it was promoted to.

Applications are soft-deleted, so ``promoted_application_id``'s
``ON DELETE SET NULL`` never fires. Deleting an application clears the link
here instead, in the same transaction, so the posting is a posting again:
back in Discover, and Promote makes a fresh application.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from platform_shared.repositories.audited_writes import update_rows
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.discovery.discovered_job import DiscoveredJob


async def clear_promotion_links(
    db: AsyncSession, user_id: uuid.UUID, application_id: uuid.UUID,
) -> None:
    """Unlink the caller's postings from ``application_id`` (more than one when
    Promote went to a twin). Clears ``promoted_at`` too, per chk_discovered_promoted."""
    await update_rows(
        db, DiscoveredJob,
        DiscoveredJob.user_id == user_id,
        DiscoveredJob.promoted_application_id == application_id,
        values={"promoted_application_id": None, "promoted_at": None},
    )


async def link_to_company(db: AsyncSession, job: DiscoveredJob, company_id: uuid.UUID) -> None:
    """Link ``job`` to the company it names."""
    job.company_id = company_id
    await db.flush()


async def link_to_application(
    db: AsyncSession, job: DiscoveredJob, application_id: uuid.UUID,
) -> None:
    """Link ``job`` to the application it was applied as, leaving its triage state."""
    job.promoted_application_id = application_id
    job.promoted_at = datetime.now(timezone.utc)
    await db.flush()


async def mark_promoted(
    db: AsyncSession, job: DiscoveredJob, application_id: uuid.UUID,
) -> None:
    """Link ``job`` to its new application and clear Saved and any dismissal.

    A promoted row is an application, in no Discover view, so it is never left
    promoted AND saved or dismissed (a dismissal may come from another device).
    """
    job.promoted_application_id = application_id
    job.promoted_at = datetime.now(timezone.utc)
    job.saved_at = None
    job.saved_before_dismissed_at = None
    job.dismissed_at = None
    job.dismissed_reason = None
    await db.flush()
