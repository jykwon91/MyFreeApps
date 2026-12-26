"""HTTP routes for Plaid bank sync.

Route prefix: /plaid. Everything is the signed-in person's own connections,
except the webhook, which is public and authenticated by Plaid's signed JWT.

Writes refuse demo workspaces: a demo must never hold a real bank login.
"""
from __future__ import annotations

import logging
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Request, Response
from platform_shared.core.limit_refusal_log_constants import LIMIT_REFUSAL_LOG_INTERVAL_SECONDS
from platform_shared.core.log_throttle import LogThrottle
from platform_shared.core.provider_webhook_limit import make_check_provider_webhook_limit

from app.core.context import RequestContext
from app.core.permissions import current_org_member, reject_demo_org_write
from app.core.plaid_constants import (
    PLAID_DISCONNECTS_PER_HOUR,
    PLAID_ERROR_INVALID_PRODUCT,
    PLAID_LIMIT_WINDOW_SECONDS,
    PLAID_LINK_CONFIG_ERROR_CODES,
    PLAID_LINK_TOKENS_PER_HOUR,
    PLAID_SYNC_TRIGGERS_PER_HOUR,
)
from app.core.plaid_not_configured_error import PlaidNotConfiguredError
from app.core.rate_limit import ClientNetworkLimiter, RateLimiter
from app.schemas.plaid.plaid_item_create_request import PlaidItemCreateRequest
from app.schemas.plaid.plaid_item_response import PlaidItemResponse
from app.schemas.plaid.plaid_link_token_request import PlaidLinkTokenRequest
from app.schemas.plaid.plaid_link_token_response import PlaidLinkTokenResponse
from app.schemas.plaid.plaid_sync_result import PlaidSyncResult
from app.services.plaid import (
    plaid_holdings_sync_service,
    plaid_item_service,
    plaid_sync_service,
    plaid_webhook_service,
    plaid_webhook_verifier,
)
from app.services.plaid.invalid_plaid_connection_error import InvalidPlaidConnectionError
from app.services.plaid.plaid_api_error import PlaidApiError
from app.services.plaid.plaid_item_not_found_error import PlaidItemNotFoundError
from app.services.plaid.plaid_login_required_error import PlaidLoginRequiredError
from app.services.plaid.plaid_webhook_verification_error import PlaidWebhookVerificationError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/plaid", tags=["plaid"])

_NOT_FOUND = "Bank connection not found"
_NOT_CONFIGURED = "Bank sync isn't set up on this server"
_PLAID_UNAVAILABLE = "The bank connection service didn't answer. Try again in a minute."
_LOGIN_REQUIRED = "login_required"
_INVESTMENTS_UNAVAILABLE = "Investment syncing isn't turned on for this server yet"
# Plaid sends a handful of webhooks per item per day; this only stops floods.
_webhook_limiter = ClientNetworkLimiter(max_attempts=120, window_seconds=60)
# Anyone can send a badly signed webhook: one WARNING a while, with the count held back.
rejected_webhook_log = LogThrottle(LIMIT_REFUSAL_LOG_INTERVAL_SECONDS)
check_webhook_limit = make_check_provider_webhook_limit(_webhook_limiter, "Plaid webhook")
# Everything a signed-in person can press that calls Plaid is charged to their own user id, before the call:
# "Sync now", connect and reconnect (each queues a background sync) share one budget.
_sync_limiter = RateLimiter(max_attempts=PLAID_SYNC_TRIGGERS_PER_HOUR, window_seconds=PLAID_LIMIT_WINDOW_SECONDS)
_link_token_limiter = RateLimiter(max_attempts=PLAID_LINK_TOKENS_PER_HOUR, window_seconds=PLAID_LIMIT_WINDOW_SECONDS)
_disconnect_limiter = RateLimiter(max_attempts=PLAID_DISCONNECTS_PER_HOUR, window_seconds=PLAID_LIMIT_WINDOW_SECONDS)


def _plaid_failure() -> HTTPException:
    # Plaid's codes are logged by the client; the person gets plain words.
    return HTTPException(status_code=502, detail=_PLAID_UNAVAILABLE)


@router.post("/link-token", response_model=PlaidLinkTokenResponse)
async def create_link_token(
    payload: PlaidLinkTokenRequest,
    ctx: RequestContext = Depends(reject_demo_org_write),
) -> PlaidLinkTokenResponse:
    _link_token_limiter.check(f"plaid-link-token:{ctx.user_id}")
    try:
        return await plaid_item_service.create_link_token(
            user_id=ctx.user_id,
            organization_id=ctx.organization_id,
            item_id=payload.item_id,
            add_investments=payload.add_investments,
            platform=payload.platform,
        )
    except PlaidItemNotFoundError as exc:
        raise HTTPException(status_code=404, detail=_NOT_FOUND) from exc
    except PlaidNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=_NOT_CONFIGURED) from exc
    except PlaidApiError as exc:
        if payload.add_investments and exc.error_code == PLAID_ERROR_INVALID_PRODUCT:
            raise HTTPException(status_code=503, detail=_INVESTMENTS_UNAVAILABLE) from exc
        if exc.error_code in PLAID_LINK_CONFIG_ERROR_CODES:
            logger.error(
                "Plaid refused a Link token over this server's setup: error_type=%s error_code=%s "
                "request_id=%s platform=%s",
                exc.error_type, exc.error_code, exc.request_id, payload.platform,
            )
            raise HTTPException(status_code=503, detail=_NOT_CONFIGURED) from exc
        raise _plaid_failure() from exc


@router.get("/items", response_model=list[PlaidItemResponse])
async def list_items(ctx: RequestContext = Depends(current_org_member)) -> list[PlaidItemResponse]:
    return await plaid_item_service.list_items(
        user_id=ctx.user_id, organization_id=ctx.organization_id,
    )


@router.post("/items", response_model=PlaidItemResponse, status_code=201)
async def connect_item(
    payload: PlaidItemCreateRequest,
    background_tasks: BackgroundTasks,
    ctx: RequestContext = Depends(reject_demo_org_write),
) -> PlaidItemResponse:
    _sync_limiter.check(f"plaid-sync:{ctx.user_id}")
    try:
        item = await plaid_item_service.connect(
            user_id=ctx.user_id, organization_id=ctx.organization_id, payload=payload,
        )
    except InvalidPlaidConnectionError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except PlaidNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=_NOT_CONFIGURED) from exc
    except PlaidApiError as exc:
        raise _plaid_failure() from exc
    # The first sync pulls up to two years of history; it runs after the
    # response so the page isn't held while it does.
    background_tasks.add_task(plaid_sync_service.sync_item_in_background, item.id)
    return item


@router.post("/items/{item_id}/sync", response_model=PlaidSyncResult)
async def sync_item(
    item_id: uuid.UUID,
    ctx: RequestContext = Depends(reject_demo_org_write),
) -> PlaidSyncResult:
    _sync_limiter.check(f"plaid-sync:{ctx.user_id}")
    try:
        return await plaid_sync_service.sync_for_user(
            item_id=item_id, user_id=ctx.user_id, organization_id=ctx.organization_id,
        )
    except PlaidItemNotFoundError as exc:
        raise HTTPException(status_code=404, detail=_NOT_FOUND) from exc
    except PlaidLoginRequiredError as exc:
        raise HTTPException(status_code=409, detail=_LOGIN_REQUIRED) from exc
    except PlaidNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=_NOT_CONFIGURED) from exc


@router.post("/items/{item_id}/reconnected", response_model=PlaidItemResponse)
async def mark_reconnected(
    item_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    ctx: RequestContext = Depends(reject_demo_org_write),
) -> PlaidItemResponse:
    _sync_limiter.check(f"plaid-sync:{ctx.user_id}")
    try:
        item = await plaid_item_service.mark_reconnected(
            item_id=item_id, user_id=ctx.user_id, organization_id=ctx.organization_id,
        )
    except PlaidItemNotFoundError as exc:
        raise HTTPException(status_code=404, detail=_NOT_FOUND) from exc
    background_tasks.add_task(plaid_sync_service.sync_item_in_background, item.id)
    return item


@router.delete("/items/{item_id}", status_code=204)
async def disconnect_item(
    item_id: uuid.UUID,
    ctx: RequestContext = Depends(reject_demo_org_write),
) -> Response:
    _disconnect_limiter.check(f"plaid-disconnect:{ctx.user_id}")
    try:
        await plaid_item_service.disconnect(
            item_id=item_id, user_id=ctx.user_id, organization_id=ctx.organization_id,
        )
    except PlaidItemNotFoundError as exc:
        raise HTTPException(status_code=404, detail=_NOT_FOUND) from exc
    except PlaidNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=_NOT_CONFIGURED) from exc
    except PlaidApiError as exc:
        raise _plaid_failure() from exc
    return Response(status_code=204)


@router.post(
    "/webhook",
    status_code=200,
    dependencies=[Depends(check_webhook_limit)],
)
async def plaid_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    plaid_verification: str | None = Header(default=None, alias="Plaid-Verification"),
) -> Response:
    """Webhooks from Plaid. Public; authenticated by Plaid's signed JWT over
    the exact body bytes."""
    body = await request.body()
    try:
        await plaid_webhook_verifier.verify(body, plaid_verification)
    except PlaidWebhookVerificationError as exc:
        rejected_webhook_log.warning(logger, "plaid", "Rejected Plaid webhook: %s", exc)
        raise HTTPException(status_code=401, detail="Invalid webhook signature") from exc
    except PlaidNotConfiguredError as exc:
        logger.error("Plaid webhook received but Plaid is not configured")
        raise HTTPException(status_code=503, detail=_NOT_CONFIGURED) from exc
    follow_up = await plaid_webhook_service.handle(body)
    if follow_up is not None and follow_up.holdings_only:
        background_tasks.add_task(
            plaid_holdings_sync_service.sync_holdings_in_background, follow_up.item_id,
        )
    elif follow_up is not None:
        background_tasks.add_task(plaid_sync_service.sync_item_in_background, follow_up.item_id)
    return Response(status_code=200)
