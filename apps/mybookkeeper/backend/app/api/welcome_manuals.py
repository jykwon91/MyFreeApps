import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.core.context import RequestContext
from app.core.permissions import current_org_member, reject_demo_org_write, require_write_access
from app.core.rate_limit import (
    welcome_manual_email_org_limiter,
    welcome_manual_email_user_limiter,
)
from app.schemas.welcome_manuals.welcome_manual_create_request import (
    WelcomeManualCreateRequest,
)
from app.schemas.welcome_manuals.welcome_manual_email_request import (
    WelcomeManualEmailRequest,
)
from app.schemas.welcome_manuals.welcome_manual_list_response import (
    WelcomeManualListResponse,
)
from app.schemas.welcome_manuals.welcome_manual_send_response import (
    WelcomeManualSendResponse,
)
from app.schemas.welcome_manuals.welcome_manual_response import WelcomeManualResponse
from app.schemas.welcome_manuals.welcome_manual_section_create_request import (
    WelcomeManualSectionCreateRequest,
)
from app.schemas.welcome_manuals.welcome_manual_section_reorder_request import (
    WelcomeManualSectionReorderRequest,
)
from app.schemas.welcome_manuals.welcome_manual_section_response import (
    WelcomeManualSectionResponse,
)
from app.schemas.welcome_manuals.welcome_manual_section_update_request import (
    WelcomeManualSectionUpdateRequest,
)
from app.schemas.welcome_manuals.welcome_manual_share_response import (
    WelcomeManualShareResponse,
)
from app.schemas.welcome_manuals.welcome_manual_update_request import (
    WelcomeManualUpdateRequest,
)
from app.services.properties.property_not_found_error import PropertyNotFoundError
from app.services.welcome_manuals import (
    welcome_manual_email_service,
    welcome_manual_section_service,
    welcome_manual_service,
    welcome_manual_share_service,
)
from app.services.welcome_manuals.welcome_manual_scope import ManualNotFoundError

router = APIRouter(prefix="/welcome-manuals", tags=["welcome-manuals"])


# ---------------------------------------------------------------------------
# Manuals
# ---------------------------------------------------------------------------


@router.get("", response_model=WelcomeManualListResponse)
async def list_welcome_manuals(
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    ctx: RequestContext = Depends(current_org_member),
) -> WelcomeManualListResponse:
    return await welcome_manual_service.list_manuals(
        ctx.organization_id, ctx.user_id, limit=limit, offset=offset,
    )


@router.post("", response_model=WelcomeManualResponse, status_code=201)
async def create_welcome_manual(
    payload: WelcomeManualCreateRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> WelcomeManualResponse:
    try:
        return await welcome_manual_service.create_manual(
            ctx.organization_id, ctx.user_id, payload,
        )
    except PropertyNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/{manual_id}", response_model=WelcomeManualResponse)
async def get_welcome_manual(
    manual_id: uuid.UUID,
    ctx: RequestContext = Depends(current_org_member),
) -> WelcomeManualResponse:
    try:
        return await welcome_manual_service.get_manual(
            ctx.organization_id, ctx.user_id, manual_id,
        )
    except ManualNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Welcome manual not found") from exc


@router.put("/{manual_id}", response_model=WelcomeManualResponse)
async def update_welcome_manual(
    manual_id: uuid.UUID,
    payload: WelcomeManualUpdateRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> WelcomeManualResponse:
    try:
        return await welcome_manual_service.update_manual(
            ctx.organization_id, ctx.user_id, manual_id, payload,
        )
    except (ManualNotFoundError, PropertyNotFoundError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.delete("/{manual_id}", status_code=204)
async def delete_welcome_manual(
    manual_id: uuid.UUID,
    ctx: RequestContext = Depends(require_write_access),
) -> Response:
    try:
        await welcome_manual_service.soft_delete_manual(
            ctx.organization_id, ctx.user_id, manual_id,
        )
    except ManualNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Welcome manual not found") from exc
    return Response(status_code=204)


@router.post("/{manual_id}/email", response_model=WelcomeManualSendResponse)
async def email_welcome_manual(
    manual_id: uuid.UUID,
    payload: WelcomeManualEmailRequest,
    ctx: RequestContext = Depends(reject_demo_org_write),
) -> WelcomeManualSendResponse:
    """Render the manual to a PDF and email it to a free-typed guest.

    Returns the recorded send (HTTP 200) including when the outcome is
    ``failed``/``skipped`` — the body's ``status`` field communicates the
    result so the frontend shows a clear message rather than a network error.
    An SMTP failure is NOT surfaced as a 5xx.

    Over the per-user hourly or per-organization daily allowance, nothing is
    rendered or sent and the answer is 429.
    """
    welcome_manual_email_user_limiter.check(f"welcome-manual-email:{ctx.user_id}")
    welcome_manual_email_org_limiter.check(f"welcome-manual-email:{ctx.organization_id}")
    try:
        return await welcome_manual_email_service.send_manual_to_guest(
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            manual_id=manual_id,
            recipient_email=str(payload.recipient_email),
            recipient_name=payload.recipient_name,
            room_id=payload.room_id,
        )
    except welcome_manual_email_service.ManualNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Welcome manual not found") from exc
    except welcome_manual_email_service.RoomNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Room not found") from exc


# ---------------------------------------------------------------------------
# Sections
# ---------------------------------------------------------------------------


@router.post(
    "/{manual_id}/sections",
    response_model=WelcomeManualSectionResponse,
    status_code=201,
)
async def add_section(
    manual_id: uuid.UUID,
    payload: WelcomeManualSectionCreateRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> WelcomeManualSectionResponse:
    try:
        return await welcome_manual_section_service.add_section(
            ctx.organization_id, ctx.user_id, manual_id,
            title=payload.title, body=payload.body, room_id=payload.room_id,
        )
    except welcome_manual_section_service.ManualNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Welcome manual not found") from exc
    except welcome_manual_section_service.RoomNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Room not found") from exc
    except welcome_manual_section_service.TooManySectionsError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


# PUT order before the {section_id} routes is unnecessary (methods differ), but
# keeping the literal-segment route here documents that "order" is reserved.
@router.put(
    "/{manual_id}/sections/order",
    response_model=list[WelcomeManualSectionResponse],
)
async def reorder_sections(
    manual_id: uuid.UUID,
    payload: WelcomeManualSectionReorderRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> list[WelcomeManualSectionResponse]:
    try:
        return await welcome_manual_section_service.reorder_sections(
            ctx.organization_id, ctx.user_id, manual_id, payload.section_ids,
        )
    except welcome_manual_section_service.ManualNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Welcome manual not found") from exc
    except welcome_manual_section_service.InvalidReorderError as exc:
        # A list that no longer matches the manual's sections is a stale client.
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.patch(
    "/{manual_id}/sections/{section_id}",
    response_model=WelcomeManualSectionResponse,
)
async def update_section(
    manual_id: uuid.UUID,
    section_id: uuid.UUID,
    payload: WelcomeManualSectionUpdateRequest,
    ctx: RequestContext = Depends(require_write_access),
) -> WelcomeManualSectionResponse:
    try:
        return await welcome_manual_section_service.update_section(
            ctx.organization_id, ctx.user_id, manual_id, section_id,
            payload.to_update_dict(),
        )
    except welcome_manual_section_service.ManualNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Welcome manual not found") from exc
    except welcome_manual_section_service.RoomNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Room not found") from exc
    except welcome_manual_section_service.SectionNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Section not found") from exc


@router.delete(
    "/{manual_id}/sections/{section_id}",
    status_code=204,
)
async def delete_section(
    manual_id: uuid.UUID,
    section_id: uuid.UUID,
    ctx: RequestContext = Depends(require_write_access),
) -> Response:
    try:
        await welcome_manual_section_service.delete_section(
            ctx.organization_id, ctx.user_id, manual_id, section_id,
        )
    except welcome_manual_section_service.ManualNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Welcome manual not found") from exc
    except welcome_manual_section_service.SectionNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Section not found") from exc
    return Response(status_code=204)


# ---------------------------------------------------------------------------
# Public share link (PIN-protected)
# ---------------------------------------------------------------------------


@router.post("/{manual_id}/share", response_model=WelcomeManualShareResponse)
async def enable_share(
    manual_id: uuid.UUID,
    ctx: RequestContext = Depends(require_write_access),
) -> WelcomeManualShareResponse:
    """Enable the public share link. Idempotent — a manual that's already
    shared returns its existing token + PIN unchanged."""
    try:
        return await welcome_manual_share_service.enable_share(
            ctx.organization_id, ctx.user_id, manual_id,
        )
    except welcome_manual_share_service.ManualNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Welcome manual not found") from exc


@router.patch("/{manual_id}/share", response_model=WelcomeManualShareResponse)
async def rotate_share_pin(
    manual_id: uuid.UUID,
    ctx: RequestContext = Depends(require_write_access),
) -> WelcomeManualShareResponse:
    """Give an already-shared manual a new random PIN (and, if guessing paused
    the share, a new link). The PIN is always server-generated; there is no
    request body."""
    try:
        return await welcome_manual_share_service.rotate_pin(
            ctx.organization_id, ctx.user_id, manual_id,
        )
    except welcome_manual_share_service.ManualNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Welcome manual not found") from exc
    except welcome_manual_share_service.ShareNotEnabledError as exc:
        raise HTTPException(status_code=404, detail="Share link is not enabled") from exc


@router.post("/{manual_id}/share/renew", response_model=WelcomeManualShareResponse)
async def renew_share(
    manual_id: uuid.UUID,
    ctx: RequestContext = Depends(require_write_access),
) -> WelcomeManualShareResponse:
    """Replace an already-shared manual's link and PIN in one step; the old
    link stops working and a pause is lifted."""
    try:
        return await welcome_manual_share_service.renew_share(
            ctx.organization_id, ctx.user_id, manual_id,
        )
    except welcome_manual_share_service.ManualNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Welcome manual not found") from exc
    except welcome_manual_share_service.ShareNotEnabledError as exc:
        raise HTTPException(status_code=404, detail="Share link is not enabled") from exc


@router.delete("/{manual_id}/share", status_code=204)
async def revoke_share(
    manual_id: uuid.UUID,
    ctx: RequestContext = Depends(require_write_access),
) -> Response:
    """Revoke the share link — clears both the token and the PIN."""
    try:
        await welcome_manual_share_service.revoke_share(
            ctx.organization_id, ctx.user_id, manual_id,
        )
    except welcome_manual_share_service.ManualNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Welcome manual not found") from exc
    return Response(status_code=204)
