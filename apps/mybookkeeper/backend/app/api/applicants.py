"""HTTP routes for the Applicants domain.

PR 3.1b shipped read-only list / detail.
PR 3.2 adds POST /applicants/promote/{inquiry_id} — atomic promotion from
an Inquiry. Screening (PR 3.3) and video-call notes (PR 3.4) follow.

PII is encrypted at rest by the SQLAlchemy ``EncryptedString`` type
decorator on the model — routes interact with plaintext only.
"""
from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.core.context import RequestContext
from app.core.permissions import current_org_member, require_write_access
from app.core.rate_limit import reveal_limiter
from app.schemas.applicants.applicant_alternate_email_request import (
    ApplicantAlternateEmailRequest,
)
from app.schemas.applicants.applicant_contact_email_request import (
    ApplicantContactEmailRequest,
)
from app.schemas.applicants.applicant_contact_phone_request import (
    ApplicantContactPhoneRequest,
)
from app.schemas.applicants.applicant_detail_response import ApplicantDetailResponse
from app.schemas.applicants.applicant_list_response import ApplicantListResponse
from app.schemas.applicants.applicant_promote_request import ApplicantPromoteRequest
from app.schemas.applicants.applicant_sensitive_response import (
    ApplicantSensitiveResponse,
)
from app.schemas.applicants.applicant_update_request import ApplicantUpdateRequest
from app.schemas.applicants.stage_transition_request import StageTransitionRequest
from app.schemas.applicants.tenancy_end_request import TenancyEndRequest
from app.schemas.applicants.tenant_list_response import TenantListResponse
from app.schemas.dates.client_local_date import ClientLocalDate
from app.services.applicants import (
    applicant_contact_service,
    applicant_contract_service,
    applicant_sensitive_service,
    applicant_service,
    applicant_stage_service,
    promote_service,
    tenancy_service,
)
from app.services.applicants.duplicate_contact_email_error import DuplicateContactEmailError

router = APIRouter(prefix="/applicants", tags=["applicants"])


@router.get("/tenants", response_model=TenantListResponse)
async def list_tenants(
    today: Annotated[ClientLocalDate, Query()],
    include_ended: bool = Query(False, description="Include ended tenants"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    ctx: RequestContext = Depends(current_org_member),
) -> TenantListResponse:
    """List applicants at stage=lease_signed.

    By default, returns active tenants only. Pass ``include_ended=true``
    to include manually-ended and contract-expired tenants.
    """
    return await tenancy_service.list_tenants(
        ctx.organization_id,
        ctx.user_id,
        include_ended=include_ended,
        today=today,
        limit=limit,
        offset=offset,
    )


@router.patch(
    "/{applicant_id}/tenancy/end",
    response_model=ApplicantDetailResponse,
)
async def end_tenancy(
    applicant_id: uuid.UUID,
    payload: TenancyEndRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> ApplicantDetailResponse:
    """End a tenant's tenancy.

    Sets ``tenant_ended_at = now()`` and writes a ``tenancy_ended`` event.
    Only applies to applicants at stage=``lease_signed``.

    Errors:
        404 — applicant not found in the calling tenant.
        409 — applicant is not at stage=lease_signed, or the tenancy already ended.
    """
    try:
        return await tenancy_service.end_tenancy(
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            applicant_id=applicant_id,
            reason=payload.reason,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Applicant not found") from exc
    except (
        tenancy_service.NotATenantError,
        tenancy_service.TenancyAlreadyEndedError,
    ) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.patch(
    "/{applicant_id}/tenancy/restart",
    response_model=ApplicantDetailResponse,
)
async def restart_tenancy(
    applicant_id: uuid.UUID,
    ctx: RequestContext = Depends(require_write_access),
) -> ApplicantDetailResponse:
    """Restart a manually-ended tenancy (clear tenant_ended_at).

    Writes a ``tenancy_restarted`` event. Only applies to tenants whose
    tenancy was manually ended (not contract-expiry — update contract_end
    instead).

    Errors:
        404 — applicant not found.
        409 — not a tenant, or tenancy was not manually ended.
    """
    try:
        return await tenancy_service.restart_tenancy(
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            applicant_id=applicant_id,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Applicant not found") from exc
    except (
        tenancy_service.NotATenantError,
        tenancy_service.TenancyNotEndedError,
    ) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("", response_model=ApplicantListResponse)
async def list_applicants(
    stage: str | None = Query(None, description="Optional stage filter"),
    include_deleted: bool = Query(False),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    ctx: RequestContext = Depends(current_org_member),
) -> ApplicantListResponse:
    return await applicant_service.list_applicants(
        ctx.organization_id,
        ctx.user_id,
        stage=stage,
        include_deleted=include_deleted,
        limit=limit,
        offset=offset,
    )


@router.post("/{applicant_id}/sensitive", response_model=ApplicantSensitiveResponse)
async def reveal_applicant_sensitive(
    applicant_id: uuid.UUID,
    response: Response,
    ctx: RequestContext = Depends(current_org_member),
) -> ApplicantSensitiveResponse:
    """Return an applicant's private details and record that this user asked.

    POST so it stays out of URL logs, caches and prefetching.
    """
    reveal_limiter.check(f"reveal:{ctx.user_id}")
    response.headers["Cache-Control"] = "no-store"
    try:
        return await applicant_sensitive_service.reveal(
            ctx.organization_id, ctx.user_id, applicant_id,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Applicant not found") from exc


@router.get("/{applicant_id}", response_model=ApplicantDetailResponse)
async def get_applicant(
    applicant_id: uuid.UUID,
    ctx: RequestContext = Depends(current_org_member),
) -> ApplicantDetailResponse:
    try:
        return await applicant_service.get_applicant(
            ctx.organization_id, ctx.user_id, applicant_id,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Applicant not found") from exc


@router.patch(
    "/{applicant_id}",
    response_model=ApplicantDetailResponse,
)
async def update_applicant(
    applicant_id: uuid.UUID,
    payload: ApplicantUpdateRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> ApplicantDetailResponse:
    """Update an applicant's contract dates.

    Both ``contract_start`` and ``contract_end`` are optional. Three
    semantically-distinct caller intents are supported:
    - omit a field → preserve the existing DB value (partial update).
    - send a date → set the field to that date.
    - send ``null`` → clear the field (set the DB column to NULL).

    The route inspects ``payload.model_fields_set`` to distinguish "omitted"
    from "explicitly null"; the service receives both the value and a
    ``*_sent`` boolean per field.

    Errors:
        404 — applicant not found in the calling tenant.
        409 — applicant is in ``lease_signed`` stage (dates are locked).
        422 — extra fields were sent (``contract_end`` is not accepted —
              it is derived from the latest signed lease).
    """
    sent = payload.model_fields_set
    try:
        return await applicant_contract_service.update_contract_dates(
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            applicant_id=applicant_id,
            contract_start=payload.contract_start,
            contract_start_sent="contract_start" in sent,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Applicant not found") from exc
    except applicant_contract_service.ContractDatesLockedError as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "CONTRACT_DATES_LOCKED",
                "message": str(exc),
            },
        ) from exc


@router.patch(
    "/{applicant_id}/contact-email",
    response_model=ApplicantDetailResponse,
)
async def update_applicant_contact_email(
    applicant_id: uuid.UUID,
    payload: ApplicantContactEmailRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> ApplicantDetailResponse:
    """Add, change or remove the applicant's contact email.

    Errors:
        404 — applicant not found in the calling tenant.
        409 — it's already their alternate email.
        422 — not a valid email, too long, or extra fields sent.
    """
    try:
        return await applicant_contact_service.update_contact_email(
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            applicant_id=applicant_id,
            contact_email=payload.contact_email,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Applicant not found") from exc
    except DuplicateContactEmailError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.patch(
    "/{applicant_id}/alternate-contact-email",
    response_model=ApplicantDetailResponse,
)
async def update_applicant_alternate_contact_email(
    applicant_id: uuid.UUID,
    payload: ApplicantAlternateEmailRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> ApplicantDetailResponse:
    """Add, change or remove the applicant's alternate email.

    Errors:
        404 — applicant not found in the calling tenant.
        409 — it's already their contact email.
        422 — not a valid email, too long, or extra fields sent.
    """
    try:
        return await applicant_contact_service.update_alternate_contact_email(
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            applicant_id=applicant_id,
            alternate_contact_email=payload.alternate_contact_email,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Applicant not found") from exc
    except DuplicateContactEmailError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.patch(
    "/{applicant_id}/contact-phone",
    response_model=ApplicantDetailResponse,
)
async def update_applicant_contact_phone(
    applicant_id: uuid.UUID,
    payload: ApplicantContactPhoneRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> ApplicantDetailResponse:
    """Add, change or remove the applicant's phone number (stored as E.164).

    Errors:
        404 — applicant not found in the calling tenant.
        422 — not a phone number, too long, or extra fields sent.
    """
    try:
        return await applicant_contact_service.update_contact_phone(
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            applicant_id=applicant_id,
            contact_phone=payload.contact_phone,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Applicant not found") from exc


@router.patch(
    "/{applicant_id}/stage",
    response_model=ApplicantDetailResponse,
)
async def transition_stage(
    applicant_id: uuid.UUID,
    payload: StageTransitionRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> ApplicantDetailResponse:
    """Manually transition an applicant to a new stage.

    The host can approve, decline, or reset an applicant without uploading
    a screening report. An ``applicant_events`` row with ``event_type =
    "stage_changed"`` is appended atomically alongside the stage update.

    Errors:
        404 — applicant not found in the calling tenant.
        422 — new_stage is not a known stage, transition is not allowed from
              the current stage, or note exceeds 500 characters.
    """
    try:
        return await applicant_stage_service.transition_stage(
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            applicant_id=applicant_id,
            new_stage=payload.new_stage,
            note=payload.note,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Applicant not found") from exc
    except (
        applicant_stage_service.InvalidStageError,
        applicant_stage_service.InvalidTransitionError,
    ) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post(
    "/promote/{inquiry_id}",
    response_model=ApplicantDetailResponse,
    status_code=200,
)
async def promote_inquiry(
    inquiry_id: uuid.UUID,
    payload: ApplicantPromoteRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> ApplicantDetailResponse:
    """Atomically promote an Inquiry into an Applicant.

    Returns the full ``ApplicantDetailResponse`` for the new applicant.

    Errors:
        404 — inquiry not found in the calling tenant.
        409 — applicant already exists for this inquiry. Body includes
              ``applicant_id`` so the frontend can navigate to it.
        409 — inquiry stage is terminal (``declined`` / ``archived``).
    """
    try:
        applicant = await promote_service.promote_from_inquiry(
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            inquiry_id=inquiry_id,
            overrides=payload,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Inquiry not found") from exc
    except promote_service.AlreadyPromotedError as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "already_promoted",
                "message": "This inquiry has already been promoted.",
                "applicant_id": str(exc.applicant_id),
            },
        ) from exc
    except promote_service.InquiryNotPromotableError as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "not_promotable",
                "message": str(exc),
                "stage": exc.stage,
            },
        ) from exc

    # Re-load through the read service so the response shape is identical
    # to GET /applicants/{id} — same Pydantic schema, same children.
    return await applicant_service.get_applicant(
        ctx.organization_id, ctx.user_id, applicant.id,
    )
