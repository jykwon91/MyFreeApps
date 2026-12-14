"""``POST /discover/jobs/{job_id}/company``: the company behind a discovered posting."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import current_active_user
from app.models.user.user import User
from app.schemas.company.company_response import CompanyResponse
from app.services.discovery import discovery_company_service

router = APIRouter(prefix="/discover", tags=["discovery"])


@router.post("/jobs/{job_id}/company", response_model=CompanyResponse)
async def link_job_company(
    job_id: uuid.UUID,
    user: User = Depends(current_active_user),
) -> CompanyResponse:
    """Find or create the posting's company and link the posting to it. Idempotent.

    Status codes:
    - 200 — the company
    - 404 — job not found / belongs to a different user
    """
    company = await discovery_company_service.link_company(user.id, job_id)
    if company is None:
        raise HTTPException(status_code=404, detail="Discovery resource not found")
    return CompanyResponse.model_validate(company)
