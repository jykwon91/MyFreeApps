"""Turn what went wrong with a Discord send into the outcome the worker records.

Every failure is logged here with its HTTP status and Discord code (or the
exception type) and the row's id, kind and event.  What the outcome says about
whether Discord may have made the message (``in_doubt``) is the one decision
the retry logic depends on:

* a 429 the client wouldn't sleep out (``DiscordRateLimitedError``): refused
  before any request was in flight, so never in doubt; carries Discord's
  ``retry_after``;
* a 502/504 from Discord's edge may hide a message that was made: in doubt;
* a timeout (``rest.bounded``) hit a request that may have reached Discord:
  in doubt;
* a transport error is in doubt unless the request never left this machine;
* anything else (bookkeeping after a send) keeps the in-flight marker: in doubt.
"""
import logging
import uuid
from datetime import timedelta
from typing import Final

import httpx
from platform_shared.services.discord import DiscordApiError, DiscordRateLimitedError

from app.services.wow import raid_notification_delivery
from app.services.wow.raid_notification_outcomes import Failed

logger = logging.getLogger(__name__)

_EDGE_STATUSES: Final = frozenset({502, 504})

LogFields = tuple[uuid.UUID, str, uuid.UUID]


def failure_outcome(exc: Exception, fields: LogFields) -> Failed:
    """Log *exc* for the row *fields* (id, kind, event id) and say what to record."""
    if isinstance(exc, DiscordRateLimitedError):
        logger.warning(
            "raid_notifications: Discord rate limited id=%s kind=%s event=%s retry_after=%.2fs global=%s discord_code=%s",
            *fields, exc.retry_after, exc.is_global, exc.code,
        )
        return Failed(
            f"discord status=429 code={exc.code}",
            retry_after=timedelta(seconds=exc.retry_after),
            global_limit=exc.is_global,
        )
    if isinstance(exc, DiscordApiError):
        logger.warning(
            "raid_notifications: Discord refused id=%s kind=%s event=%s status=%d discord_code=%s",
            *fields, exc.status, exc.code,
        )
        return Failed(f"discord status={exc.status} code={exc.code}", in_doubt=exc.status in _EDGE_STATUSES)
    if isinstance(exc, TimeoutError):
        logger.warning("raid_notifications: Discord timed out id=%s kind=%s event=%s", *fields)
        return Failed("discord timeout", in_doubt=True)
    if isinstance(exc, httpx.HTTPError):
        logger.warning(
            "raid_notifications: transport error id=%s kind=%s event=%s error=%s", *fields, type(exc).__name__
        )
        return Failed(
            f"transport {type(exc).__name__}", in_doubt=not raid_notification_delivery.request_never_sent(exc)
        )
    logger.error("raid_notifications: crashed id=%s kind=%s event=%s", *fields, exc_info=exc)
    return Failed(f"unexpected {type(exc).__name__}", in_doubt=True)
