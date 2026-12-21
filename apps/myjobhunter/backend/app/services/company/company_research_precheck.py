"""The cheap read that comes before a research charge."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from app.core.company_research_constants import COMPANY_RESEARCH_CLAIM_LEASE
from app.db.session import AsyncSessionLocal
from app.repositories.company import company_repository
from app.services.company.research_already_running_error import ResearchAlreadyRunningError


async def precheck_run(*, company_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    """False if the company is not the user's, so the route can 404 before any charge.

    Raises:
        ResearchAlreadyRunningError: a live run holds the company. Advisory only: ``claim_run``
            is the atomic claim and still decides.
    """
    async with AsyncSessionLocal() as db:
        company = await company_repository.get_by_id(db, company_id, user_id)
    if company is None:
        return False
    started = company.research_started_at
    if started is not None and started > datetime.now(timezone.utc) - COMPANY_RESEARCH_CLAIM_LEASE:
        raise ResearchAlreadyRunningError
    return True
