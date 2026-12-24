"""Shared transparency router factory — public endpoints, no auth.

Each app mounts this with ``app.include_router(build_transparency_router(settings))``.
Both routes are PUBLIC (the ``/support`` page is unauthenticated) and use
resource-level paths — host Caddy strips the ``/api`` prefix and FastAPI's
``root_path`` records it, so the router itself carries no ``/api`` (matching
the rest of the platform's routers):

    GET  /transparency             — public, cached-by-CDN-friendly read of
                                     this month's costs vs donations. Always
                                     200 with the TransparencyResponse shape;
                                     ``configured=false`` tells the widget to
                                     hide itself.
    POST /donations/kofi-webhook   — Ko-fi donation webhook receiver. Only the
                                     primary app has a verification token, and
                                     Ko-fi targets exactly one URL, so only the
                                     primary ever processes one.

Read-path error mapping mirrors the widget's three states: unconfigured
storage (dev / pre-setup) → 200 ``configured=false`` (hide); transient /
corrupt → 503 (widget shows "temporarily unavailable"); object missing →
200 ``configured=false``.
"""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import ValidationError

from platform_shared.core.limit_refusal_log_constants import LIMIT_REFUSAL_LOG_INTERVAL_SECONDS
from platform_shared.core.log_throttle import LogThrottle
from platform_shared.core.provider_webhook_limit import make_check_provider_webhook_limit
from platform_shared.core.rate_limit import ClientNetworkLimiter, make_check_client_network_limit
from platform_shared.core.storage import STORAGE_UNAVAILABLE_ERRORS, describe_storage_error
from platform_shared.core.transparency_limit_constants import (
    KOFI_LOGGED_FIELD_MAX_CHARS,
    KOFI_WEBHOOK_WINDOW_SECONDS,
    KOFI_WEBHOOKS_PER_NETWORK,
    TRANSPARENCY_READ_WINDOW_SECONDS,
    TRANSPARENCY_READS_PER_NETWORK,
)
from platform_shared.schemas.common import StatusResponse
from platform_shared.schemas.transparency import TransparencyResponse
from platform_shared.services.transparency import (
    donation_store,
    kofi_service,
    transparency_store,
)
from platform_shared.services.transparency.donation_outcome import DonationOutcome
from platform_shared.services.transparency.transparency_store import StorageNotConfiguredError

logger = logging.getLogger(__name__)

# Webhook response status for each outcome. "ignored" is still a 200: the
# payload is unusable, and a re-delivery would be just as unusable.
_OUTCOME_STATUS: dict[DonationOutcome, str] = {
    DonationOutcome.RECORDED: "ok",
    DonationOutcome.DUPLICATE: "duplicate",
    DonationOutcome.REFUSED: "ignored",
}

_KOFI_WEBHOOK_ROUTE = "Ko-fi webhook"

# The webhook is unauthenticated, so a caller sending wrong tokens (or posting to an
# app that has none) would log a WARNING, and report to Sentry, once per request.
# The first line per kind logs at once; later ones are counted into the next line.
kofi_rejection_log = LogThrottle(LIMIT_REFUSAL_LOG_INTERVAL_SECONDS)


def build_transparency_router(settings: object) -> APIRouter:
    """Construct the public transparency router bound to ``settings``.

    Args:
        settings: The app's settings object — must expose the MinIO fields,
            ``transparency_shared_bucket``, and ``kofi_verification_token``
            (BaseAppSettings provides all of these). Closed over by the route
            handlers so platform_shared stays decoupled from any app's
            concrete Settings subclass.
    """
    router = APIRouter(tags=["transparency"])
    read_limiter = ClientNetworkLimiter(TRANSPARENCY_READS_PER_NETWORK, TRANSPARENCY_READ_WINDOW_SECONDS)
    webhook_limiter = ClientNetworkLimiter(KOFI_WEBHOOKS_PER_NETWORK, KOFI_WEBHOOK_WINDOW_SECONDS)

    @router.get(
        "/transparency",
        response_model=TransparencyResponse,
        dependencies=[Depends(make_check_client_network_limit(read_limiter, "Transparency page"))],
    )
    async def get_transparency() -> TransparencyResponse:
        now = datetime.now(timezone.utc)
        try:
            document, records = await asyncio.gather(
                asyncio.to_thread(transparency_store.load_document, settings),  # type: ignore[arg-type]
                asyncio.to_thread(
                    donation_store.load_month_donations_cached,
                    settings,  # type: ignore[arg-type]
                    transparency_store.month_key(now),
                ),
            )
        except StorageNotConfiguredError:
            # MinIO unconfigured (local dev / before the operator sets it up).
            # Report "not configured" so the widget hides rather than erroring.
            return transparency_store.project_response(None, now, [])
        except (*STORAGE_UNAVAILABLE_ERRORS, ValidationError, ValueError) as exc:
            # Storage failing (an S3 error code such as SlowDown, an unreadable
            # reply, MinIO unreachable) or a corrupt object: an honest
            # "temporarily unavailable". Don't masquerade it as "not
            # configured", which would silently hide a real backend problem.
            logger.warning("transparency read failed: %s", describe_storage_error(exc))
            raise HTTPException(
                status_code=503, detail="transparency_unavailable",
            ) from exc
        return transparency_store.project_response(document, now, records)

    @router.post(
        "/donations/kofi-webhook",
        response_model=StatusResponse,
        dependencies=[Depends(make_check_provider_webhook_limit(webhook_limiter, _KOFI_WEBHOOK_ROUTE))],
    )
    async def kofi_webhook(request: Request) -> StatusResponse:
        raw = await request.body()
        payload_dict = kofi_service.parse_kofi_form_body(raw)
        if payload_dict is None:
            raise HTTPException(status_code=400, detail="invalid_webhook_body")
        payload = kofi_service.KofiPayload(payload_dict)

        expected = getattr(settings, "kofi_verification_token", "")
        if not expected:
            # Not the configured writer. Ko-fi targets exactly one URL, so this
            # is misrouted traffic against a permanently-wrong endpoint — return
            # 404 (not 503, which would make Ko-fi retry forever) so it stops.
            suppressed = kofi_rejection_log.suppressed_to_report("unconfigured")
            if suppressed is not None:
                logger.warning(
                    "Ko-fi webhook received but this app has no "
                    "KOFI_VERIFICATION_TOKEN (not the transparency primary); "
                    "%d more since the last line",
                    suppressed,
                )
            raise HTTPException(
                status_code=404, detail="transparency_writer_not_configured",
            )

        if not kofi_service.verify_kofi_token(payload, expected_token=expected):
            suppressed = kofi_rejection_log.suppressed_to_report("token_mismatch")
            if suppressed is not None:
                logger.warning(
                    "Ko-fi webhook verification_token mismatch: message_id=%r type=%r; "
                    "%d more since the last line",
                    # The caller wrote both, so they're quoted and cut short.
                    payload.message_id[:KOFI_LOGGED_FIELD_MAX_CHARS],
                    payload.type[:KOFI_LOGGED_FIELD_MAX_CHARS],
                    suppressed,
                )
            raise HTTPException(status_code=401, detail="invalid_verification_token")

        try:
            outcome = await asyncio.to_thread(
                kofi_service.record_donation, settings, payload,  # type: ignore[arg-type]
            )
        except (
            *STORAGE_UNAVAILABLE_ERRORS, StorageNotConfiguredError, ValidationError, ValueError,
        ) as exc:
            # Surface a 500 so Ko-fi retries — never silently drop a donation.
            logger.error(
                "Ko-fi webhook storage failure: message_id=%s error=%s",
                payload.message_id,
                describe_storage_error(exc),
            )
            raise HTTPException(
                status_code=500, detail="transparency_store_error",
            ) from exc

        return StatusResponse(status=_OUTCOME_STATUS[outcome])

    return router


__all__ = ["build_transparency_router"]
