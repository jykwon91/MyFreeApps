"""Discovery fetch service — orchestrates one fetch cycle for a saved search.

Pipeline (one HTTP call to the source, one DB transaction):

1. Look up the DiscoverySource row, verify it belongs to the caller.
2. Insert a DiscoveryFetch row with ``status='running'`` (audit trail).
3. Dispatch to the per-source adapter (today: JSearch only).
4. Bulk-upsert the normalized postings into ``discovered_jobs`` —
   idempotent on ``(user_id, source, source_external_id)``; a posting already
   stored under another id or source is a twin and not saved again.
5. Mark the fetch row complete (success / partial / error) with counts
   + duration.
6. Update the DiscoverySource audit columns (last_fetched_at,
   last_seen_posted_at, consecutive_failures, last_error_message).

All five are committed in a single DB transaction so a partial fetch
never leaves orphan audit rows.

Source registry: ``_ADAPTERS`` maps the source enum value to its
``SourceAdapter``. Adding a new source = one entry here + one new
adapter file under ``app/services/discovery/sources/``.
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.discovery_source_failure_messages import (
    DISCOVERY_PARTIAL_SAVE_MESSAGE_TEMPLATE,
    DISCOVERY_SAVE_FAILED_MESSAGE,
)
from app.db.session import unit_of_work
from app.repositories.discovery import (
    discovery_duplicate_repository,
    discovery_posting_repository,
    discovery_repository,
    discovery_source_repository,
)
from app.schemas.discovery.greenhouse_source_config import GreenhouseSourceConfig
from app.schemas.discovery.jsearch_source_config import JSearchSourceConfig
from app.schemas.discovery.lever_source_config import LeverSourceConfig
from app.services.discovery.discovery_fetch_errors import (
    DiscoveryFetchError,
    DiscoveryPersistenceError,
    DiscoverySourceInactiveError,
    DiscoverySourceMissingQueryError,
    DiscoverySourceNotFoundError,
    DiscoveryUnsupportedSourceError,
)
from app.services.discovery.discovery_fetch_failure_message import stored_failure_message
from app.services.discovery.discovery_post_fetch_filters import apply_post_fetch_filters
from app.services.discovery.sources import greenhouse, jsearch, lever
from app.services.discovery.sources.source_adapter import SourceAdapter

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Source registry
# ---------------------------------------------------------------------------


# Each adapter's fetch takes the DiscoverySource.config dict and returns a
# list of RawPosting dicts. Add new entries here as adapters come online.
async def _run_jsearch(config: dict[str, Any]) -> list[dict]:
    # Validate the stored config through the typed schema. ``parse_or_default``
    # logs + returns defaults on validation failure rather than crashing
    # the worker — but at write time, ``DiscoverySourceCreate`` rejects
    # typos with a 422, so a row reaching this code with a malformed
    # config is either pre-validation (legacy) or a direct DB edit.
    typed = JSearchSourceConfig.parse_or_default(config)

    base_query = _build_jsearch_query(typed)
    if not base_query:
        raise DiscoverySourceMissingQueryError(
            "JSearch source missing required config.query (or config.roles)",
        )

    # JSearch's /search endpoint takes location inside the query string
    # (e.g. "developer in Chicago"). If the operator filled the dedicated
    # location field, fold it into the query so the source-side filter
    # narrows results instead of returning the world and filtering later.
    if typed.location:
        location = typed.location.strip()
        # Don't double-append "in <X>" if the operator already wrote it.
        if location and " in " not in base_query.lower():
            query = f"{base_query} in {location}"
        else:
            query = base_query
    else:
        query = base_query

    return await jsearch.search(
        query=query,
        page=1,
        num_pages=settings.discovery_jsearch_pages_per_fetch,
        date_posted=typed.date_posted,
        country=typed.country,
        remote_jobs_only=typed.remote_jobs_only,
        employment_types=typed.employment_type or None,
        job_requirements=typed.experience or None,
    )


def _build_jsearch_query(config: JSearchSourceConfig) -> str:
    """Assemble the JSearch query string from a typed config.

    Two shapes accepted (both fields are on the typed config):

    1. **Legacy** — caller pre-built the Boolean string in ``config.query``.
       We use it verbatim. Sources created before the structured-input
       redesign land here.
    2. **Structured** — caller supplied ``config.roles`` (list of titles)
       and/or ``config.skills`` (list of skill names). We assemble:

           ("Role 1" OR "Role 2") (Skill1 OR Skill2)

       Quoted phrases for multi-word roles, parens around the OR
       group so JSearch treats it as a single clause.

    Empty / missing → returns "" and the caller raises.
    """
    raw_query = (config.query or "").strip()
    if raw_query:
        return raw_query

    role_parts = [r.strip() for r in config.roles if r.strip()]
    skill_parts = [s.strip() for s in config.skills if s.strip()]

    parts: list[str] = []

    if role_parts:
        # Quote multi-word role titles so JSearch matches the phrase.
        quoted = [
            f'"{r}"' if " " in r else r for r in role_parts
        ]
        if len(quoted) == 1:
            parts.append(quoted[0])
        else:
            parts.append("(" + " OR ".join(quoted) + ")")

    if skill_parts:
        if len(skill_parts) == 1:
            parts.append(skill_parts[0])
        else:
            parts.append("(" + " OR ".join(skill_parts) + ")")

    return " ".join(parts).strip()


async def _run_greenhouse(
    config: dict[str, Any],
) -> tuple[list[dict], str | None]:
    """Validate Greenhouse config and invoke the adapter.

    Unlike JSearch, there is no meaningful default config to fall back to
    if the board_token is missing — we let ``parse_or_default`` raise
    and the fetch-service error handler marks the source as errored.

    Returns a ``(postings, resolved_company_name)`` tuple.
    ``resolved_company_name`` is non-None when the fetch service should
    write it back to the source's config JSONB to skip the metadata call
    on the next fetch.
    """
    typed = GreenhouseSourceConfig.parse_or_default(config)
    return await greenhouse.fetch_board(board_token=typed.board_token, config=typed)


async def _run_lever(config: dict[str, Any]) -> list[dict]:
    """Validate Lever config and invoke the adapter.

    Same reasoning as _run_greenhouse: no meaningful default when
    company_slug is missing.
    """
    typed = LeverSourceConfig.parse_or_default(config)
    return await lever.fetch_postings(company_slug=typed.company_slug, config=typed)


_ADAPTERS: dict[str, SourceAdapter[list[dict]]] = {
    # A few pages of a ranked search.
    "jsearch": SourceAdapter(fetch=_run_jsearch, returns_complete_listing=False),
    # The company's whole board.
    "lever": SourceAdapter(fetch=_run_lever, returns_complete_listing=True),
}

# Greenhouse gets a dedicated slot because its adapter returns a tuple
# ``(postings, resolved_company_name)`` — the second element lets the
# fetch service persist the company display name back to the JSONB config
# so subsequent fetches skip the metadata round-trip.
_GREENHOUSE_ADAPTER: SourceAdapter[tuple[list[dict], str | None]] = SourceAdapter(
    fetch=_run_greenhouse, returns_complete_listing=True,
)


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------


async def fetch_source(
    user_id: uuid.UUID,
    source_id: uuid.UUID,
) -> dict:
    """Run one fetch cycle for ``source_id`` on behalf of ``user_id``.

    Returns a dict summarizing the result::

        {
            "fetch_id": uuid,
            "status": "success" | "partial" | "error",
            "fetched_count": int,
            "new_count": int,
            "updated_count": int,
            "duration_ms": int,
            "error_message": str | None,
        }

    Raises:
        DiscoverySourceNotFoundError: ``source_id`` doesn't exist or
            doesn't belong to ``user_id``.
        DiscoverySourceInactiveError: source is deactivated.
        DiscoveryUnsupportedSourceError: no adapter for this source kind.
        DiscoveryFetchError: adapter raised an unexpected error.

    The cycle runs in one ``unit_of_work``. When the adapter fails, or none of
    the postings it returned can be saved, the audit row and the source's
    failure are committed first, then the error is raised. Any other failure
    rolls the cycle back; it is then recorded in a transaction of its own and
    raised as ``DiscoveryPersistenceError``.
    """
    try:
        async with unit_of_work() as db:
            result, failure = await _fetch_in_transaction(db, user_id, source_id)
    except DiscoveryFetchError:
        raise
    except Exception as exc:
        logger.exception("discovery fetch could not be saved: source_id=%s", source_id)
        await _record_rolled_back_fetch(user_id, source_id)
        raise DiscoveryPersistenceError(f"discovery_source {source_id} fetch not saved") from exc
    if failure is not None:
        raise failure
    assert result is not None
    return result


async def _record_rolled_back_fetch(user_id: uuid.UUID, source_id: uuid.UUID) -> None:
    """Put a failed fetch on the saved search after its transaction was lost.

    If the database can't take this either, that is logged and the caller still
    raises the original failure.
    """
    try:
        async with unit_of_work() as db:
            source = await discovery_source_repository.get_source(db, source_id, user_id)
            if source is None:
                return
            fetch = await discovery_repository.start_fetch(
                db, user_id=user_id, discovery_source_id=source.id, source=source.source,
            )
            await discovery_repository.complete_fetch(
                db, fetch, status="error", error_message=DISCOVERY_SAVE_FAILED_MESSAGE,
            )
            await discovery_source_repository.mark_source_fetched(
                db, source, success=False, error_message=DISCOVERY_SAVE_FAILED_MESSAGE,
            )
    except Exception:
        logger.exception("discovery fetch failure not recorded: source_id=%s", source_id)


async def _fetch_in_transaction(
    db: AsyncSession,
    user_id: uuid.UUID,
    source_id: uuid.UUID,
) -> tuple[dict | None, Exception | None]:
    """One fetch cycle within ``db``'s transaction.

    Returns ``(summary, None)``, or ``(None, error)`` once a failure has been
    recorded, so the caller raises it after the commit.
    """
    source = await discovery_source_repository.get_source(db, source_id, user_id)
    if source is None:
        raise DiscoverySourceNotFoundError(
            f"discovery_source {source_id} not found",
        )
    if not source.is_active:
        raise DiscoverySourceInactiveError(
            f"discovery_source {source_id} is inactive",
        )

    is_greenhouse = source.source == "greenhouse"
    if is_greenhouse:
        # Greenhouse adapter returns (postings, resolved_company_name) so it
        # bypasses the generic _ADAPTERS dispatch.
        pass
    elif source.source not in _ADAPTERS:
        raise DiscoveryUnsupportedSourceError(
            f"no adapter registered for source kind {source.source!r}",
        )

    # ---- Audit start ----
    fetch = await discovery_repository.start_fetch(
        db,
        user_id=user_id,
        discovery_source_id=source.id,
        source=source.source,
    )

    # ---- Run adapter ----
    fetched_count = 0
    new_count = 0
    updated_count = 0
    status = "success"
    error_message: str | None = None
    max_posted_at = None
    # Greenhouse: company name resolved from metadata or cache.  Non-None
    # signals the fetch service should write it back to the config JSONB.
    greenhouse_resolved_name: str | None = None

    adapter = _GREENHOUSE_ADAPTER if is_greenhouse else _ADAPTERS[source.source]

    try:
        if is_greenhouse:
            postings, greenhouse_resolved_name = await _GREENHOUSE_ADAPTER.fetch(
                source.config or {},
            )
        else:
            postings = await adapter.fetch(source.config or {})
    except Exception as exc:
        # Persist the audit row + source-level failure, then re-raise
        # the ORIGINAL exception so the route layer can map typed
        # adapter errors (JSearchAuthError → 503, JSearchTransientError
        # → 502 specific) to specific HTTP statuses. The previous
        # ``raise DiscoveryFetchError(str(exc)) from exc`` pattern
        # silently downgraded every adapter failure to the generic 502
        # branch — operators got "JSearch upstream is unavailable"
        # when the real issue was a missing API key (which deserves
        # 503 + a key-config message).
        # The adapter's text (URLs, provider bodies) goes to the log only;
        # the saved search and the audit row store fixed copy.
        logger.warning(
            "discovery fetch failed: source=%s id=%s error_type=%s",
            source.source, source.id, type(exc).__name__, exc_info=True,
        )
        error_message = stored_failure_message(exc)
        await discovery_repository.complete_fetch(
            db, fetch, status="error", error_message=error_message,
        )
        await discovery_source_repository.mark_source_fetched(
            db, source, success=False, error_message=error_message,
        )
        return None, exc

    fetched_count = len(postings)

    # Capture the set of source_external_ids this fetch returned BEFORE the
    # operator's post-fetch filters run. Expiry compares against what the
    # SOURCE returned, not what survived our filters — a
    # posting the operator excluded by keyword/salary is still live upstream
    # and must not be marked expired. ``str(...)`` mirrors the normalization
    # in each adapter (source_external_id is always coerced to str there).
    seen_external_ids = [
        str(p["source_external_id"])
        for p in postings
        if p.get("source_external_id") is not None
    ]

    # ---- Apply operator's post-fetch filters (min salary, excluded keywords) ----
    postings = apply_post_fetch_filters(postings, source.config or {}, source_id=source.id)

    # ---- Upsert ----
    # Every write below (upserts and the expiry sweeps) runs under the user's
    # posting lock, so a triage write can't interleave its row locks.
    await discovery_duplicate_repository.lock_users_postings(db, user_id)
    failed_count = twin_count = 0
    if postings:
        counts = await discovery_posting_repository.upsert_postings(
            db,
            user_id=user_id,
            fetch_id=fetch.id,
            postings=postings,
        )
        new_count, updated_count = counts.new, counts.updated
        twin_count, failed_count = counts.twins, counts.failed
        # A stored row a twin was listed for is still listed, under its own id or not.
        seen_external_ids.extend(counts.twin_holder_external_ids)
        # Compute the watermark candidate from the postings we just upserted.
        for p in postings:
            posted_at = p.get("posted_at")
            if posted_at is not None and (
                max_posted_at is None or posted_at > max_posted_at
            ):
                max_posted_at = posted_at

    # ---- Expire postings that are gone ----
    # CRITICAL GUARD: absence means "taken down" only for a source that returns
    # its complete listing, and only when the adapter succeeded (its failure
    # returned above) AND the SOURCE returned a non-empty result
    # (``fetched_count`` is the raw count before our post-fetch filters) — never
    # mass-expire the whole inbox on a transient blank. Other sources' postings
    # age out instead; a declared ``source_expires_at`` is applied by the inbox
    # query. A posting that couldn't be saved is still in ``seen_external_ids``.
    if not adapter.returns_complete_listing:
        expired_count = await discovery_repository.mark_unseen_as_expired(
            db,
            user_id=user_id,
            source=source.source,
            last_seen_before=datetime.now(timezone.utc)
            - timedelta(days=settings.discovery_max_unseen_days),
            seen_external_ids=seen_external_ids,
        )
        if expired_count:
            logger.info(
                "discovery expired %d posting(s) unseen for %d days: source=%s id=%s",
                expired_count, settings.discovery_max_unseen_days,
                source.source, source.id,
            )
    elif fetched_count > 0 and seen_external_ids:
        expired_count = await discovery_repository.mark_missing_as_expired(
            db,
            user_id=user_id,
            discovery_source_id=source.id,
            seen_external_ids=seen_external_ids,
        )
        if expired_count:
            logger.info(
                "discovery expired %d vanished posting(s): source=%s id=%s",
                expired_count, source.source, source.id,
            )

    # ---- Persist Greenhouse company name cache ----
    # When the adapter resolved a company display name that differs from
    # whatever was previously cached (or it's the first fetch), write it
    # back into the source's config JSONB so the next fetch can skip the
    # metadata round-trip.  It commits with the rest of this fetch.
    if is_greenhouse and greenhouse_resolved_name is not None:
        current_cached = (source.config or {}).get("resolved_company_name")
        if greenhouse_resolved_name != current_cached:
            await discovery_source_repository.cache_resolved_company_name(
                db, source, greenhouse_resolved_name,
            )

    # ---- Audit complete + source watermark ----
    if failed_count:
        if new_count or updated_count or twin_count:
            status = "partial"
            error_message = DISCOVERY_PARTIAL_SAVE_MESSAGE_TEMPLATE.format(failed=failed_count)
        else:
            status = "error"
            error_message = DISCOVERY_SAVE_FAILED_MESSAGE
    await discovery_repository.complete_fetch(
        db,
        fetch,
        status=status,
        fetched_count=fetched_count,
        new_count=new_count,
        updated_count=updated_count,
        error_message=error_message,
    )
    await discovery_source_repository.mark_source_fetched(
        db,
        source,
        # A partial save is a working source: no "Fetch failed" badge (consecutive_failures), message kept.
        success=status != "error",
        error_message=error_message,
        seen_posted_at=max_posted_at,
    )

    logger.info(
        "discovery fetch done: source=%s fetch_id=%s status=%s fetched=%d new=%d updated=%d twins=%d failed=%d",
        source.source, fetch.id, status, fetched_count, new_count, updated_count, twin_count, failed_count,
    )
    if status == "error":
        return None, DiscoveryPersistenceError(
            f"none of discovery_source {source_id}'s postings could be saved",
        )

    return {
        "fetch_id": fetch.id,
        "status": fetch.status,
        "fetched_count": fetch.fetched_count,
        "new_count": fetch.new_count,
        "updated_count": fetch.updated_count,
        "duration_ms": fetch.duration_ms,
        "error_message": fetch.error_message,
    }, None
