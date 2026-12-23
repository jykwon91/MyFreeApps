"""HTTP routes for signed leases.

The route prefix is ``/signed-leases`` (not ``/leases``) because the route
tree already has ``/tenants/leases`` for the unrelated financial-record
``leases`` table. Frontend exposes ``/leases`` to the user — that's a
client-side route.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from typing import Literal

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Body,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
)
from platform_shared.api.storage_http import storage_not_configured_http_exception

from app.api.lease_reference_error_mapping import lease_reference_errors
from app.api.lease_render_error_mapping import lease_render_errors
from app.api.signed_lease_import_files import read_import_files
from app.core.context import RequestContext
from app.core.lease_enums import SIGNED_LEASE_STATUSES
from app.core.permissions import current_org_member, require_write_access
from app.schemas.leases.email_lease_to_tenant_request import EmailLeaseToTenantRequest
from app.schemas.leases.extend_lease_request import ExtendLeaseRequest
from app.schemas.leases.signed_lease_add_templates_request import (
    SignedLeaseAddTemplatesRequest,
)
from app.schemas.leases.signed_lease_create_request import (
    SignedLeaseCreateRequest,
)
from app.schemas.leases.signed_lease_generate_request import (
    SignedLeaseGenerateRequest,
)
from app.schemas.leases.signed_lease_list_response import (
    SignedLeaseListResponse,
)
from app.schemas.leases.signed_lease_response import SignedLeaseResponse
from app.schemas.leases.signed_lease_template_prefill_request import (
    SignedLeaseTemplatePrefillRequest,
)
from app.schemas.leases.signed_lease_template_prefill_response import (
    SignedLeaseTemplatePrefillResponse,
)
from app.schemas.leases.signed_lease_update_request import (
    SignedLeaseUpdateRequest,
)
from app.services.leases import (
    lease_email_service,
    lease_extension_service,
    lease_template_service,
    signed_lease_service,
)
from app.services.leases.lease_email_service import (
    send_extension_addendum_to_tenant,
    send_lease_to_tenant,
)

router = APIRouter(prefix="/signed-leases", tags=["signed-leases"])


@router.post("", response_model=SignedLeaseResponse, status_code=201)
async def create_lease(
    payload: SignedLeaseCreateRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> SignedLeaseResponse:
    try:
        with lease_reference_errors():
            return await signed_lease_service.create_lease(
                user_id=ctx.user_id,
                organization_id=ctx.organization_id,
                template_ids=payload.resolved_template_ids,
                applicant_id=payload.applicant_id,
                listing_id=payload.listing_id,
                property_id=payload.property_id,
                values=payload.values,
                parent_lease_id=payload.parent_lease_id,
            )
    except lease_template_service.TemplateNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Template not found") from exc
    except signed_lease_service.MissingRequiredValuesError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except signed_lease_service.InvalidParentLeaseError as exc:
        raise HTTPException(
            status_code=422,
            detail={"code": "INVALID_PARENT_LEASE", "message": str(exc)},
        ) from exc
    except signed_lease_service.SuccessorAlreadyExistsError as exc:
        raise HTTPException(
            status_code=409,
            detail={"code": "SUCCESSOR_ALREADY_EXISTS", "message": str(exc)},
        ) from exc


@router.post("/import", response_model=SignedLeaseResponse, status_code=201)
async def import_lease(
    applicant_id: uuid.UUID = Form(...),
    listing_id: uuid.UUID | None = Form(None),
    property_id: uuid.UUID | None = Form(None),
    starts_on: _dt.date | None = Form(None),
    ends_on: _dt.date | None = Form(None),
    notes: str | None = Form(None),
    status: str = Form("signed"),
    parent_lease_id: uuid.UUID | None = Form(None),
    files: list[UploadFile] = File(...),
    ctx: RequestContext = Depends(require_write_access),
) -> SignedLeaseResponse:
    if not files:
        raise HTTPException(status_code=422, detail="At least one file is required")
    if status not in SIGNED_LEASE_STATUSES:
        raise HTTPException(status_code=422, detail=f"Invalid status: {status}")
    if notes is not None and len(notes) > 2000:
        raise HTTPException(status_code=422, detail="Notes must be 2000 characters or fewer")

    file_tuples = await read_import_files(files)

    try:
        with lease_reference_errors():
            return await signed_lease_service.import_signed_lease(
                user_id=ctx.user_id,
                organization_id=ctx.organization_id,
                applicant_id=applicant_id,
                listing_id=listing_id,
                property_id=property_id,
                starts_on=starts_on,
                ends_on=ends_on,
                notes=notes,
                status=status,
                files=file_tuples,
                parent_lease_id=parent_lease_id,
            )
    except signed_lease_service.InvalidParentLeaseError as exc:
        raise HTTPException(
            status_code=422,
            detail={"code": "INVALID_PARENT_LEASE", "message": str(exc)},
        ) from exc
    except signed_lease_service.SuccessorAlreadyExistsError as exc:
        raise HTTPException(
            status_code=409,
            detail={"code": "SUCCESSOR_ALREADY_EXISTS", "message": str(exc)},
        ) from exc
    except signed_lease_service.AttachmentTooLargeError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except signed_lease_service.AttachmentTypeRejectedError as exc:
        raise HTTPException(status_code=415, detail=str(exc)) from exc
    except signed_lease_service.StorageNotConfiguredError as exc:
        raise storage_not_configured_http_exception(exc) from exc


@router.get("", response_model=SignedLeaseListResponse)
async def list_leases(
    applicant_id: uuid.UUID | None = Query(None),
    listing_id: uuid.UUID | None = Query(None),
    status: str | None = Query(None),
    group: Literal["current", "ended"] | None = Query(None),
    starts_after: _dt.date | None = Query(None),
    starts_before: _dt.date | None = Query(None),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    ctx: RequestContext = Depends(current_org_member),
) -> SignedLeaseListResponse:
    return await signed_lease_service.list_leases(
        user_id=ctx.user_id,
        organization_id=ctx.organization_id,
        applicant_id=applicant_id,
        listing_id=listing_id,
        status=status,
        group=group,
        starts_after=starts_after,
        starts_before=starts_before,
        limit=limit,
        offset=offset,
    )


@router.get("/{lease_id}", response_model=SignedLeaseResponse)
async def get_lease(
    lease_id: uuid.UUID,
    ctx: RequestContext = Depends(current_org_member),
) -> SignedLeaseResponse:
    try:
        return await signed_lease_service.get_lease(
            user_id=ctx.user_id,
            organization_id=ctx.organization_id,
            lease_id=lease_id,
        )
    except signed_lease_service.SignedLeaseNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lease not found") from exc


@router.patch("/{lease_id}", response_model=SignedLeaseResponse)
async def update_lease(
    lease_id: uuid.UUID,
    payload: SignedLeaseUpdateRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> SignedLeaseResponse:
    try:
        with lease_render_errors(), lease_reference_errors():
            return await signed_lease_service.update_lease(
                user_id=ctx.user_id,
                organization_id=ctx.organization_id,
                lease_id=lease_id,
                notes=payload.notes,
                status=payload.status,
                values=payload.values,
                auto_email_tenant=payload.auto_email_tenant,
                property_id=payload.property_id,
            )
    except signed_lease_service.SignedLeaseNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lease not found") from exc
    except signed_lease_service.InvalidStatusTransitionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/{lease_id}", status_code=204)
async def delete_lease(
    lease_id: uuid.UUID,
    ctx: RequestContext = Depends(require_write_access),
) -> Response:
    try:
        await signed_lease_service.soft_delete_lease(
            user_id=ctx.user_id,
            organization_id=ctx.organization_id,
            lease_id=lease_id,
        )
    except signed_lease_service.SignedLeaseNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lease not found") from exc
    return Response(status_code=204)


@router.post(
    "/{lease_id}/template-prefill",
    response_model=SignedLeaseTemplatePrefillResponse,
)
async def prefill_addendum_placeholders(
    lease_id: uuid.UUID,
    payload: SignedLeaseTemplatePrefillRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> SignedLeaseTemplatePrefillResponse:
    """Return resolved + unresolved placeholder values for adding templates.

    The frontend calls this after the host picks templates in the "Add
    template" modal. Returns one row per non-signature, non-computed
    placeholder so the values form can render with auto-filled defaults
    for known fields (tenant name, lease dates, property address, etc.)
    and empty inputs for fields that need manual entry.
    """
    try:
        return await signed_lease_service.prefill_addendum_placeholders(
            user_id=ctx.user_id,
            organization_id=ctx.organization_id,
            lease_id=lease_id,
            template_ids=payload.template_ids,
            today=payload.today,
        )
    except signed_lease_service.SignedLeaseNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lease not found") from exc
    except lease_template_service.TemplateNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Template not found") from exc


@router.post("/{lease_id}/templates", response_model=SignedLeaseResponse)
async def add_templates_to_lease(
    lease_id: uuid.UUID,
    payload: SignedLeaseAddTemplatesRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> SignedLeaseResponse:
    """Add one or more templates to an existing lease and render them.

    Works for both generated and imported leases. For imported leases the
    caller MUST pass ``values`` covering at least the required, non-signature,
    non-computed placeholders that don't have an auto-resolvable
    ``default_source``. Returns the updated ``SignedLeaseResponse`` (templates
    + attachments refreshed).
    """
    try:
        with lease_render_errors():
            return await signed_lease_service.add_templates_and_generate(
                user_id=ctx.user_id,
                organization_id=ctx.organization_id,
                lease_id=lease_id,
                template_ids=payload.template_ids,
                today=payload.today,
                values_override=payload.values,
            )
    except signed_lease_service.SignedLeaseNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lease not found") from exc
    except lease_template_service.TemplateNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Template not found") from exc


@router.post("/{lease_id}/generate", response_model=SignedLeaseResponse)
async def generate_lease(
    lease_id: uuid.UUID,
    payload: SignedLeaseGenerateRequest,
    background_tasks: BackgroundTasks,
    ctx: RequestContext = Depends(require_write_access),
) -> SignedLeaseResponse:
    try:
        with lease_render_errors():
            detail, should_auto_email = await signed_lease_service.generate_lease(
                user_id=ctx.user_id,
                organization_id=ctx.organization_id,
                lease_id=lease_id,
                today=payload.today,
            )
    except signed_lease_service.SignedLeaseNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lease not found") from exc

    # Schedule auto-email out-of-band — never blocks the HTTP response.
    # send_lease_to_tenant is fail-soft: skips silently with a logged
    # event row when the applicant has no contact_email or when SMTP
    # isn't configured.
    if should_auto_email:
        background_tasks.add_task(
            send_lease_to_tenant,
            lease_id=lease_id,
            user_id=ctx.user_id,
            organization_id=ctx.organization_id,
        )

    return detail


@router.post("/{lease_id}/email-tenant", status_code=202)
async def email_lease_to_tenant(
    lease_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    payload: EmailLeaseToTenantRequest | None = Body(default=None),
    ctx: RequestContext = Depends(require_write_access),
) -> dict[str, bool]:
    """Manually queue a tenant email for an existing lease.

    The optional body's ``attachment_ids`` picks which files go out (default:
    every emailable file). 422 with a message when an id isn't an emailable
    file of this lease.

    Returns 202 ``{"queued": true}`` — the actual SMTP send happens in
    a background task. Returns 422 ``"applicant_email_missing"`` when
    the applicant has no contact_email so the host knows to fix the
    applicant record before retrying. 404 if the lease isn't visible
    to the caller.
    """
    attachment_ids = set(payload.attachment_ids) if payload and payload.attachment_ids else None
    await _require_tenant_email(lease_id, ctx, attachment_ids)

    background_tasks.add_task(
        send_lease_to_tenant,
        lease_id=lease_id,
        user_id=ctx.user_id,
        organization_id=ctx.organization_id,
        attachment_ids=attachment_ids,
    )
    return {"queued": True}


async def _require_tenant_email(
    lease_id: uuid.UUID, ctx: RequestContext, attachment_ids: set[uuid.UUID] | None = None,
) -> None:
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


@router.post("/{lease_id}/extend", response_model=SignedLeaseResponse)
async def extend_lease(
    lease_id: uuid.UUID,
    payload: ExtendLeaseRequest,
    background_tasks: BackgroundTasks,
    ctx: RequestContext = Depends(require_write_access),
) -> SignedLeaseResponse:
    """Extend a signed/active lease's end date.

    Renders an extension addendum PDF from the system-default boilerplate,
    attaches it to the lease as ``signed_addendum``, appends a
    ``lease_term_versions`` row, and updates ``signed_leases.ends_on``.
    Optionally emails that addendum to the tenant, best-effort, after commit.

    Errors:
        403 — ``email_tenant`` from a demo account; nothing is extended.
        404 — lease not found / not in the calling tenant.
        409 — lease status is not signed/active, or ``new_ends_on`` is not
              strictly after the current ``ends_on``, or the lease has no
              current end date set.
        422 — request body validation (missing date, bad format, ``notes``
              over the length cap, unknown field), or ``email_tenant`` with no
              email on file (``applicant_email_missing``; nothing is extended).
    """
    if payload.email_tenant:
        await _require_tenant_email(lease_id, ctx)

    try:
        detail, addendum_attachment_id = await lease_extension_service.extend_lease(
            user_id=ctx.user_id,
            organization_id=ctx.organization_id,
            lease_id=lease_id,
            new_ends_on=payload.new_ends_on,
            notes=payload.notes,
        )
    except lease_extension_service.SignedLeaseNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lease not found") from exc
    except lease_extension_service.InvalidLeaseStatusForExtensionError as exc:
        raise HTTPException(
            status_code=409,
            detail={"code": "INVALID_STATUS_FOR_EXTENSION", "message": str(exc)},
        ) from exc
    except lease_extension_service.MissingCurrentEndDateError as exc:
        raise HTTPException(
            status_code=409,
            detail={"code": "MISSING_CURRENT_END_DATE", "message": str(exc)},
        ) from exc
    except lease_extension_service.NewEndDateNotAfterCurrentError as exc:
        raise HTTPException(
            status_code=409,
            detail={"code": "NEW_END_DATE_NOT_AFTER_CURRENT", "message": str(exc)},
        ) from exc

    if payload.email_tenant:
        background_tasks.add_task(
            send_extension_addendum_to_tenant,
            lease_id=lease_id,
            addendum_attachment_id=addendum_attachment_id,
            user_id=ctx.user_id,
            organization_id=ctx.organization_id,
        )

    return detail


@router.post(
    "/{lease_id}/extensions/{version_id}/undo",
    response_model=SignedLeaseResponse,
)
async def undo_lease_extension(
    lease_id: uuid.UUID,
    version_id: uuid.UUID,
    ctx: RequestContext = Depends(require_write_access),
) -> SignedLeaseResponse:
    """Undo a recent lease extension (within the 30-day window).

    Soft-deletes the matching ``lease_term_versions`` row and recomputes
    ``signed_leases.ends_on`` from the now-latest version. The rendered
    addendum attachment is preserved as an audit trail.

    Errors:
        404 — lease not found, or version_id not on this lease.
        409 — undo refused: version is the seed row, isn't the latest
              extension, or the 30-day window has expired.
    """
    try:
        return await lease_extension_service.undo_extension(
            user_id=ctx.user_id,
            organization_id=ctx.organization_id,
            lease_id=lease_id,
            version_id=version_id,
        )
    except lease_extension_service.SignedLeaseNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Lease not found") from exc
    except lease_extension_service.ExtensionNotFoundError as exc:
        raise HTTPException(
            status_code=404, detail="Extension not found",
        ) from exc
    except lease_extension_service.CannotUndoSeedRowError as exc:
        raise HTTPException(
            status_code=409,
            detail={"code": "CANNOT_UNDO_SEED_ROW", "message": str(exc)},
        ) from exc
    except lease_extension_service.NotLatestExtensionError as exc:
        raise HTTPException(
            status_code=409,
            detail={"code": "NOT_LATEST_EXTENSION", "message": str(exc)},
        ) from exc
    except lease_extension_service.NoEarlierTermError as exc:
        raise HTTPException(
            status_code=409,
            detail={"code": "NO_EARLIER_TERM", "message": str(exc)},
        ) from exc
    except lease_extension_service.UndoWindowExpiredError as exc:
        raise HTTPException(
            status_code=409,
            detail={"code": "UNDO_WINDOW_EXPIRED", "message": str(exc)},
        ) from exc
