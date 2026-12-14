"""Give a discovered posting its company, so people can be saved there."""
from __future__ import annotations

import uuid

from app.db.session import unit_of_work
from app.models.company.company import Company
from app.repositories.discovery import discovery_promotion_repository, discovery_repository
from app.services.company import company_service


async def link_company(user_id: uuid.UUID, discovered_job_id: uuid.UUID) -> Company | None:
    """The posting's company, found by name or created, and linked to the posting.

    A posting already linked keeps its company, even one since renamed. The row
    lock makes a repeated request wait for the first, so it can't create the
    company twice. ``None`` if the posting isn't the caller's.
    """
    async with unit_of_work() as db:
        job = await discovery_repository.get_discovered(
            db, discovered_job_id, user_id, for_update=True,
        )
        if job is None:
            return None
        if job.company_id is not None:
            linked = await company_service.get_company(db, user_id, job.company_id)
            if linked is not None:
                return linked
        company = await company_service.find_or_create_by_name(db, user_id, job.company_name)
        await discovery_promotion_repository.link_to_company(db, job, company.id)
        return company
