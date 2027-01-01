"""Discord HTTP interactions endpoint — POST /discord/interactions.

Public URL:  https://mygamingassistant.myfreeapps.org/api/discord/interactions
FastAPI path: /discord/interactions  (Caddy strips the /api prefix; see
              apps/mygamingassistant/docker/Caddyfile.docker ``handle /api/*``).

This module is only mounted when ``settings.discord_enabled=True`` (see
``app/main.py _mount_public_routes``).  When disabled, the route is absent
(404) — fail-closed, nothing leaks.

Interaction flow
----------------
Discord sends a signed POST on every interaction (slash command, button, ...).
We MUST respond within 3 seconds.  This handler:

  1. Ed25519 signature verification — ``verify_discord`` dependency raises
     HTTPException(401) on any failure (bad signature, stale timestamp,
     missing headers).  Discord validates this on Interactions Endpoint URL
     save; if we 401, they won't accept the URL.  Only failures are charged to
     ``interactions_limiter`` (per network, 429 once full): every real
     interaction comes from Discord's servers, so a per-network budget on
     those would be one bucket shared by every user.  Signed interactions
     are limited per Discord user instead (``interaction_user_limiter``),
     answered with a private "slow down" rather than an error.

  2. PING (type 1) → immediate PONG (type 1).

  3. APPLICATION_COMMAND (type 2) → dispatched by command name through
     ``app.services.discord.dispatcher.dispatch_application_command`` —
     slash commands and the raid post's right-click menu alike.
     Exceptions are caught here: we always return an ephemeral error message
     rather than letting a 500 propagate (Discord would show the interaction
     as "failed" with no message, which is worse UX).

  4. MESSAGE_COMPONENT (type 3) → dispatched by custom_id prefix through
     ``dispatch_message_component`` (raid signup buttons, pickers, confirms).

  5. APPLICATION_COMMAND_AUTOCOMPLETE (type 4) → ``dispatch_autocomplete``;
     on any error, an empty choice list (autocomplete can't show messages).

  6. MODAL_SUBMIT (type 5) → dispatched by custom_id prefix through
     ``dispatch_modal_submit`` (the leader's ping message form).

  7. Any other type → ephemeral "Unsupported interaction type" (safe fallback).

3-second budget
---------------
Handlers do local DB work only (one transaction per interaction) and return
the callback body.  Outbound Discord REST calls (posting a raid, editing the
public post after a private flow, DMs) are queued on FastAPI
``BackgroundTasks`` and run after the response is sent — see
``app/services/discord/raid_publisher.py``.

Every interaction's age on arrival (now minus the creation time in its
snowflake ID) is logged, at WARNING once it has used most of the budget.
That splits a "This interaction failed" in two: a slow handler shows up as
a long duration on the request's ``POST /discord/interactions`` log line,
a request that reached us late as a large age here.

Signature verification
-----------------------
``verify_discord`` reads ``settings.discord_public_key`` at call time so
tests can monkeypatch the key without rebuilding the app.
"""
import logging
import time
from typing import Any, Final

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request

from platform_shared.core.limit_refusal_log_constants import LIMIT_REFUSAL_LOG_INTERVAL_SECONDS
from platform_shared.core.log_throttle import LogThrottle
from platform_shared.core.provider_webhook_limit import check_provider_webhook_limit
from platform_shared.core.rate_limit import ClientNetworkLimiter
from platform_shared.core.rate_limiter import RateLimiter
from platform_shared.services.discord import (
    CALLBACK_TYPE_PONG,
    INTERACTION_TYPE_APPLICATION_COMMAND,
    INTERACTION_TYPE_AUTOCOMPLETE,
    INTERACTION_TYPE_MESSAGE_COMPONENT,
    INTERACTION_TYPE_MODAL_SUBMIT,
    INTERACTION_TYPE_PING,
)
from platform_shared.services.discord.signature import verify_discord_request

from app.core.config import settings
from app.services.discord.dispatcher import (
    dispatch_application_command,
    dispatch_autocomplete,
    dispatch_message_component,
    dispatch_modal_submit,
)
from app.services.discord.interaction import (
    autocomplete_response,
    ephemeral_response,
    snowflake_created_ms,
)
from app.services.discord.raid_copy import GENERIC_ERROR, TOO_FAST

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/discord", tags=["discord"])

# Discord fails an interaction it has no answer to 3 s after creating it.
_LATE_ARRIVAL_MS: Final = 2000

# Requests that fail the signature check, per client network.
interactions_limiter = ClientNetworkLimiter(
    max_attempts=settings.discord_interactions_rate_limit_per_minute, window_seconds=60,
)
# Signed interactions, per Discord user.
interaction_user_limiter = RateLimiter(
    max_attempts=settings.discord_interactions_per_user_per_minute, window_seconds=60,
)
_user_refusal_log = LogThrottle(LIMIT_REFUSAL_LOG_INTERVAL_SECONDS)
# A signed interaction with no user id (Discord always sends one, past PING) shares one key.
_NO_USER_KEY: Final = "no-user"


async def verify_discord(request: Request) -> Any:
    """FastAPI dependency: verify Discord Ed25519 signature + return parsed JSON.

    Reads ``settings.discord_public_key`` at request time so tests can
    monkeypatch the key via ``monkeypatch.setattr(settings, "discord_public_key",
    test_key_hex)``.  Raises HTTPException(401) on any signature failure, or
    429 once ``interactions_limiter``'s per-network budget of failures is
    spent (logged, throttled).  A signed request is never charged to it.
    """
    try:
        return await verify_discord_request(request, public_key_hex=settings.discord_public_key)
    except HTTPException:
        check_provider_webhook_limit(interactions_limiter, request, "Discord interactions")
        raise


def _interaction_user_id(payload: dict[str, Any]) -> str:
    """The verified payload's user: ``member.user.id`` in a server, ``user.id`` in a DM."""
    member = payload.get("member")
    user = member.get("user") if isinstance(member, dict) else None
    if not isinstance(user, dict):
        user = payload.get("user")
    return str(user.get("id") or "") if isinstance(user, dict) else ""


def _user_is_over_budget(payload: dict[str, Any]) -> bool:
    """Charge the interaction to its Discord user; True (and a throttled WARNING) once their minute is spent."""
    user_id = _interaction_user_id(payload) or _NO_USER_KEY
    if interaction_user_limiter.try_acquire(user_id):
        return False
    _user_refusal_log.warning(logger, "discord-user", "Discord interactions refused by the per-user limit: user=%s", user_id)
    return True


def _log_arrival(payload: dict[str, Any]) -> None:
    """Log how old the interaction already is — see "3-second budget" above."""
    created_ms = snowflake_created_ms(payload.get("id"))
    if created_ms is None:
        return
    age_ms = int(time.time() * 1000) - created_ms
    data = payload.get("data")
    name = None
    if isinstance(data, dict):
        name = data.get("name") or data.get("custom_id")
    level = logging.WARNING if age_ms >= _LATE_ARRIVAL_MS else logging.INFO
    logger.log(level, "Discord interaction type=%s name=%r age_ms=%d", payload.get("type"), name, age_ms)


@router.post("/interactions")
async def interactions(
    background: BackgroundTasks,
    payload: Any = Depends(verify_discord),
) -> dict[str, Any]:
    """Handle all Discord interactions.

    Must respond within 3 seconds: handlers only touch the local database;
    Discord REST calls go on ``background`` and run after the response.
    """
    if not isinstance(payload, dict):
        return ephemeral_response("Unsupported interaction type.")
    _log_arrival(payload)
    interaction_type: int = payload.get("type", 0)

    # --- PING: Discord uses this to verify the interactions endpoint URL ---
    if interaction_type == INTERACTION_TYPE_PING:
        return {"type": CALLBACK_TYPE_PONG}

    if _user_is_over_budget(payload):
        if interaction_type == INTERACTION_TYPE_AUTOCOMPLETE:
            return autocomplete_response([])
        return ephemeral_response(TOO_FAST)

    # --- Slash commands ---
    if interaction_type == INTERACTION_TYPE_APPLICATION_COMMAND:
        try:
            return await dispatch_application_command(payload, background)
        except Exception:
            logger.exception(
                "Unhandled exception in Discord command handler: command=%r",
                payload.get("data", {}).get("name"),
            )
            return ephemeral_response(GENERIC_ERROR)

    # --- Autocomplete suggestions for command options ---
    if interaction_type == INTERACTION_TYPE_AUTOCOMPLETE:
        try:
            return await dispatch_autocomplete(payload)
        except Exception:
            logger.exception(
                "Unhandled exception in Discord autocomplete handler: command=%r",
                payload.get("data", {}).get("name"),
            )
            return autocomplete_response([])

    # --- Button / select-menu components ---
    if interaction_type == INTERACTION_TYPE_MESSAGE_COMPONENT:
        try:
            return await dispatch_message_component(payload, background)
        except Exception:
            logger.exception(
                "Unhandled exception in Discord component handler: custom_id=%r",
                payload.get("data", {}).get("custom_id"),
            )
            return ephemeral_response(GENERIC_ERROR)

    # --- A modal's submit (the form a button opened) ---
    if interaction_type == INTERACTION_TYPE_MODAL_SUBMIT:
        try:
            return await dispatch_modal_submit(payload, background)
        except Exception:
            logger.exception(
                "Unhandled exception in Discord modal handler: custom_id=%r",
                payload.get("data", {}).get("custom_id"),
            )
            return ephemeral_response(GENERIC_ERROR)

    # --- Unknown / unsupported type ---
    logger.warning(
        "Discord: received unsupported interaction type %r — returning safe fallback",
        interaction_type,
    )
    return ephemeral_response("Unsupported interaction type.")
