"""Public, unauthenticated routes for the guest welcome-manual share link
(PIN-protected).

Exposes:
- ``GET /public/welcome-manuals/{token}`` — gate check. Returns
  ``{"requires_pin": true}`` and NOTHING else if the token resolves to an
  active share; 404 for unknown/revoked tokens (indistinguishable).
- ``POST /public/welcome-manuals/{token}/unlock`` — verifies the PIN (in the
  body, never the URL) and returns the guest-safe manual projection.

Mirrors ``public_inquiries.py``'s registration style: no ``/api`` prefix
(Caddy / the Vite dev proxy strip ``/api`` before requests reach FastAPI —
see the detailed comment in that module), and no ``current_org_member`` /
auth dependency. Defense-in-depth is the PIN itself and three limits on wrong
PINs (see ``welcome_manual_share_service``): a lockout per (manual, client
network), a per-network limit across guides, and a freeze of the share once
wrong PINs from every network add up to the manual's cap.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request

from platform_shared.core.client_network import client_network_key

from app.core.rate_limit import (
    check_welcome_manual_gate_rate_limit,
    check_welcome_manual_unlock_not_blocked,
    record_failed_welcome_manual_unlock,
)
from app.schemas.welcome_manuals.public_welcome_manual_response import (
    PublicWelcomeManualResponse,
)
from app.schemas.welcome_manuals.welcome_manual_share_gate_response import (
    WelcomeManualShareGateResponse,
)
from app.schemas.welcome_manuals.welcome_manual_unlock_request import (
    WelcomeManualUnlockRequest,
)
from app.services.welcome_manuals import welcome_manual_share_service

router = APIRouter(prefix="/public/welcome-manuals", tags=["public-welcome-manuals"])


@router.get(
    "/{token}",
    response_model=WelcomeManualShareGateResponse,
    dependencies=[Depends(check_welcome_manual_gate_rate_limit)],
)
async def get_share_gate(token: str) -> WelcomeManualShareGateResponse:
    """Existence check only. 404 for unknown/revoked tokens — never leaks
    the manual's title or any content before the PIN is verified."""
    exists = await welcome_manual_share_service.get_public_gate(token)
    if not exists:
        raise HTTPException(status_code=404, detail="Guide not found")
    return WelcomeManualShareGateResponse()


@router.post(
    "/{token}/unlock",
    response_model=PublicWelcomeManualResponse,
    # Every try is charged to the share-link budget the gate page uses, so an unknown,
    # revoked or frozen token (a database read each) is limited too; a wrong PIN also
    # spends the tighter unlock budget, which the second dependency refuses on.
    dependencies=[Depends(check_welcome_manual_gate_rate_limit), Depends(check_welcome_manual_unlock_not_blocked)],
)
async def unlock_share(
    token: str,
    request: Request,
    payload: WelcomeManualUnlockRequest,
) -> PublicWelcomeManualResponse:
    """Verify the PIN and, on success, return the guest-safe manual
    projection. See ``welcome_manual_share_service.unlock_public`` for the
    limits. A locked-out client surfaces as the service's
    ``HTTPException(429)``, which propagates unchanged. A frozen share answers
    404 like a revoked one: no retry helps, the guest needs a new link from the
    host, and the guide page says so for either."""
    try:
        return await welcome_manual_share_service.unlock_public(
            token, payload.pin, client_network_key(request),
        )
    except (
        welcome_manual_share_service.ManualNotFoundError,
        welcome_manual_share_service.ShareFrozenError,
    ) as exc:
        raise HTTPException(status_code=404, detail="Guide not found") from exc
    except welcome_manual_share_service.IncorrectPinError as exc:
        record_failed_welcome_manual_unlock(request)
        raise HTTPException(status_code=401, detail="incorrect_pin") from exc
