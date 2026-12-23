"""Pre-queue checks for emailing a lease to its tenant, mapped to HTTP errors."""
from __future__ import annotations

import uuid

from fastapi import HTTPException

from app.core.context import RequestContext
from app.services.leases import lease_email_service


async def require_tenant_email(
    lease_id: uuid.UUID, ctx: RequestContext, attachment_ids: set[uuid.UUID] | None = None,
) -> None:
    """Raise the 403/404/422 that stops a send before anything is queued."""
    try:
        await lease_email_service.assert_can_email_tenant(
            lease_id=lease_id,
            user_id=ctx.user_id,
            organization_id=ctx.organization_id,
            attachment_ids=attachment_ids,
        )
    except lease_email_service.DemoWorkspaceEmailError as exc:
        raise HTTPException(
            status_code=403, detail="This feature is not available for demo accounts",
        ) from exc
    except lease_email_service.LeaseNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lease not found") from exc
    except lease_email_service.ApplicantEmailMissingError as exc:
        raise HTTPException(
            status_code=422, detail="applicant_email_missing",
        ) from exc
    except lease_email_service.InvalidEmailAttachmentError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
