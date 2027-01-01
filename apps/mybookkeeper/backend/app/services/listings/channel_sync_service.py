"""Inbound iCal poll service.

Per RENTALS_PLAN.md PR 1.4: every 15 minutes the scheduler polls each
channel_listing with a non-NULL ``ical_import_url``, parses the response
with ``icalendar``, and reconciles the resulting events against the
DB-stored blackouts for that (listing, source) pair:

- New UID → insert
- Existing UID with new dates → update in place
- UID disappears → delete (cancellation), unless the stay is already over

On HTTP / parse failure we log the real error and set ``last_import_error``
on the channel_listing row to fixed copy chosen by the error's class (the
error's own text names the feed's host or a private IP), and PRESERVE
the existing blackouts — better to hold a few stale dates than to
over-block by accident or under-block during a transient outage.

The poll goes through ``platform_shared.core.capped_fetch`` (SSRF guard on
every hop, one overall deadline, a streamed size cap; limits in
``app.core.ical_feed_constants``). ``settings.app_url`` is sent
as the ``User-Agent`` so channels can identify the source of the polls
in their logs.
"""
from __future__ import annotations

import logging
import traceback
from datetime import datetime, timezone
from typing import Literal

import httpx

from platform_shared.core.audit_actor import audit_actor
from platform_shared.core.capped_fetch import fetch_capped
from platform_shared.core.capped_fetch_error import CappedFetchError
from platform_shared.core.storable_exception_text import storable_exception_text
from platform_shared.core.url_safety import UnsafeURLError
from platform_shared.services.storage.stored_object_cleanup import delete_stored_files

from app.core.config import settings
from app.core.ical_feed_constants import (
    ICAL_FEED_MAX_BYTES,
    ICAL_FEED_MAX_REDIRECTS,
    ICAL_FEED_PHASE_TIMEOUT_SECONDS,
    ICAL_FEED_TOTAL_TIMEOUT_SECONDS,
)
from app.core.storage import get_storage
from app.core.url_redaction import redact_url, redact_urls_in_text
from app.db.session import unit_of_work
from app.models.listings.channel_listing import ChannelListing
from app.repositories import channel_listing_repo, listing_blackout_repo
from app.repositories.listings import listing_blackout_attachment_repo
from app.services.listings.channel_import_failure_message import import_failure_message
from app.services.listings.ical_parser import parse_ical_blackouts

logger = logging.getLogger(__name__)

ImportErrorCategory = Literal["transient", "auth", "config", "unknown"]

def _failure_message(exc: BaseException) -> str:
    """Exception text safe to log: httpx embeds the full feed URL in it."""
    return redact_urls_in_text(f"{type(exc).__name__}: {storable_exception_text(exc)}")


def _user_agent() -> str:
    base = settings.app_url or "https://mybookkeeper.app"
    return f"MyBookkeeper-iCal-Poller/1.0 ({base})"


async def _fetch(url: str, *, client: httpx.AsyncClient) -> bytes:
    """Fetch a single iCal feed within its time and size limits.

    The feed URL is user-supplied (``ical_import_url``). ``fetch_capped``
    checks every hop with the SSRF guard before egress, bounds the whole
    fetch with one deadline, and stops reading once the body passes the cap.

    Raises:
        UnsafeURLError: the URL (or a redirect hop) resolves to a non-public
            address, or is not http(s) on a standard web port.
        CappedFetchError: timeout, non-2xx response, network failure, too
            many redirects, or a body over ``ICAL_FEED_MAX_BYTES``.
    """
    response = await fetch_capped(
        client,
        url,
        max_bytes=ICAL_FEED_MAX_BYTES,
        total_timeout_seconds=ICAL_FEED_TOTAL_TIMEOUT_SECONDS,
        max_redirects=ICAL_FEED_MAX_REDIRECTS,
        headers={"User-Agent": _user_agent(), "Accept": "text/calendar"},
    )
    return response.content


def _category_for(exc: CappedFetchError) -> ImportErrorCategory:
    """Who can fix a failed fetch: the channel (auth), the host (config) or time."""
    if exc.reason == "http_status" and exc.status_code is not None:
        if exc.status_code in (401, 403):
            return "auth"
        if 400 <= exc.status_code < 500:
            return "config"
        return "transient"
    if exc.reason in (
        "too_large", "too_many_redirects", "bad_encoding", "unexpected_content_type",
    ):
        return "config"
    return "transient"


async def poll_one(
    channel_listing: ChannelListing,
    *,
    client: httpx.AsyncClient,
) -> None:
    """Poll a single channel_listing and reconcile its blackouts.

    Updates ``last_imported_at`` / ``last_import_error`` either way.
    Each poll is its own transaction so a failure on listing N does
    not roll back the success of listing N-1.
    """
    if channel_listing.ical_import_url is None:
        return

    # Logs name the redacted feed only (host plus a short hash): the feed URL
    # itself is a secret.
    feed = redact_url(channel_listing.ical_import_url)
    category: ImportErrorCategory
    try:
        payload = await _fetch(channel_listing.ical_import_url, client=client)
        parsed = parse_ical_blackouts(payload)
    except CappedFetchError as exc:
        # fetch_capped already logged the reason and host; its message names
        # the host only.
        category = _category_for(exc)
        logger.warning(
            "iCal poll %s for channel_listing=%s url=%s: %s: %s",
            category, channel_listing.id, feed, type(exc).__name__, exc,
        )
        async with unit_of_work() as db:
            await channel_listing_repo.mark_imported(
                db,
                channel_listing.id,
                last_imported_at=datetime.now(timezone.utc),
                last_import_error=import_failure_message(exc),
                last_import_error_category=category,
            )
        return
    except UnsafeURLError as exc:
        # SSRF guard rejected the (user-supplied) feed URL or a redirect hop.
        # A configuration problem the operator fixes by editing the URL — not
        # a transient outage, and not worth an exception-level stack trace.
        category = "config"
        message = _failure_message(exc)
        logger.warning(
            "iCal poll blocked unsafe URL for channel_listing=%s url=%s: %s",
            channel_listing.id, feed, message,
        )
        async with unit_of_work() as db:
            await channel_listing_repo.mark_imported(
                db,
                channel_listing.id,
                last_imported_at=datetime.now(timezone.utc),
                last_import_error=import_failure_message(exc),
                last_import_error_category=category,
            )
        return
    except Exception as exc:  # noqa: BLE001 — parse errors, unexpected failures
        category = "unknown"
        message = _failure_message(exc)
        # No exc_info: the exception message holds the feed URL, and the
        # traceback Sentry receives would carry it. Log the redacted message plus
        # the bare call stack instead so the failure stays diagnosable.
        logger.error(
            "iCal poll unknown error for channel_listing=%s url=%s: %s\n%s",
            channel_listing.id, feed, message,
            "".join(traceback.format_tb(exc.__traceback__)),
        )
        async with unit_of_work() as db:
            await channel_listing_repo.mark_imported(
                db,
                channel_listing.id,
                last_imported_at=datetime.now(timezone.utc),
                last_import_error=import_failure_message(exc),
                last_import_error_category=category,
            )
        return

    seen_uids = {p.uid for p in parsed}

    async with unit_of_work() as db:
        for parsed_event in parsed:
            await listing_blackout_repo.record_feed_event(
                db,
                listing_id=channel_listing.listing_id,
                source=channel_listing.channel_id,
                uid=parsed_event.uid,
                starts_on=parsed_event.starts_on,
                ends_on=parsed_event.ends_on,
                feed_uids=seen_uids,
            )

        files_before = await listing_blackout_attachment_repo.list_storage_keys(
            db, channel_listing.listing_id, channel_listing.channel_id,
        )
        # UIDs that disappeared from the feed are cancellations — drop them,
        # unless the stay is over: channels stop listing those.
        await listing_blackout_repo.delete_missing_uids(
            db,
            listing_id=channel_listing.listing_id,
            source=channel_listing.channel_id,
            keep_uids=seen_uids,
            ending_after=datetime.now(timezone.utc).date(),
        )
        files_after = await listing_blackout_attachment_repo.list_storage_keys(
            db, channel_listing.listing_id, channel_listing.channel_id,
        )

        await channel_listing_repo.mark_imported(
            db,
            channel_listing.id,
            last_imported_at=datetime.now(timezone.utc),
            last_import_error=None,
        )
    removed_files = sorted(files_before - files_after)
    if removed_files:
        await delete_stored_files(get_storage(), removed_files)


async def poll_all() -> int:
    """Poll every channel_listing with an inbound iCal URL.

    Returns the count of rows polled. Errors on individual rows are
    logged + recorded on the row but do not stop the loop. Each feed's
    writes are audited as the listing's owner.
    """
    async with unit_of_work() as db:
        rows = await channel_listing_repo.list_pollable(db)

    if not rows:
        return 0

    polled = 0
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(ICAL_FEED_PHASE_TIMEOUT_SECONDS),
    ) as client:
        for row, owner_id in rows:
            with audit_actor(owner_id):
                await poll_one(row, client=client)
            polled += 1

    return polled
