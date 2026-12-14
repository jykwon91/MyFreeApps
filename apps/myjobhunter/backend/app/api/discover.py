"""HTTP routes for the /discover surface — proactive job discovery.

Endpoints:

- ``POST /discover/sources``                  — create a saved search
- ``GET  /discover/sources``                  — list saved searches
- ``DELETE /discover/sources/{id}``           — deactivate (soft-delete)
- ``POST /discover/sources/{id}/refresh``     — trigger a fetch cycle
- ``GET  /discover``                          — list discovered jobs (inbox / saved / dismissed / all)
- ``POST /discover/{id}/dismiss``             — hide a discovered job
- ``POST /discover/{id}/undo-dismiss``        — restore a dismissed job to the inbox
- ``POST /discover/{id}/save``                — keep a discovered job for later

Auth: every endpoint requires an authenticated user via
``current_active_user``. Tenant scoping is mandatory — all queries
filter by ``user_id`` at the repository layer (reached via services).

Rate-limit: ``POST /discover/sources/{id}/refresh`` calls JSearch which
is paid + per-month-quota. Cap at 30 / 5 min per user. The other endpoints
are cheap and don't need throttling beyond the global gateway.
"""
from __future__ import annotations

import logging
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_active_user
from app.core.config import settings
from app.core.discovered_job_conflicts import (
    ALREADY_APPLIED_CODE,
    ALREADY_APPLIED_MESSAGE,
    DUPLICATE_CODE,
    DUPLICATE_MESSAGE,
    NO_LONGER_LISTED_CODE,
    NO_LONGER_LISTED_MESSAGE,
)
from app.core.discovered_job_state import DiscoveredJobState
from app.core.discovery_refresh_messages import (
    DISCOVERY_FETCH_FAILED_DETAIL,
    DISCOVERY_SOURCE_UNSUPPORTED_DETAIL,
    DISCOVERY_UPSTREAM_UNAVAILABLE_DETAIL,
)
from app.core.rate_limit import RateLimiter, check_user_rate_limit
from app.db.session import get_db
from app.mappers.discovered_job_mapper import to_discovered_job_response
from app.models.user.user import User
from app.schemas.application.application_response import ApplicationResponse
from app.schemas.discovery.discovery_schemas import (
    DiscoveredJobDismissRequest,
    DiscoveredJobListResponse,
    DiscoveryFetchResultResponse,
    DiscoverySourceCreate,
    DiscoverySourcePatch,
    DiscoverySourceResponse,
)
from app.services.discovery.discovery_inbox_service import (
    DiscoveredJobAlreadyAppliedError,
    DiscoveredJobDuplicateError,
    DiscoveredJobNoLongerListedError,
)
from app.services.discovery.discovery_promote_service import (
    DiscoveryPromoteError,
)
from app.services.discovery.discovery_source_service import (
    DiscoverySourceNameConflictError,
)
from app.services.discovery import (
    discovery_embedding_service,
    discovery_fetch_service,
    discovery_inbox_service,
    discovery_promote_service,
    discovery_score_service,
    discovery_source_service,
)
from app.services.discovery.discovery_fetch_failure_message import stored_failure_message
from app.services.discovery.discovery_fetch_errors import (
    DiscoveryFetchError,
    DiscoveryPersistenceError,
    DiscoverySourceInactiveError,
    DiscoverySourceNotFoundError,
    DiscoveryUnsupportedSourceError,
)
from app.services.discovery.sources.greenhouse import GreenhouseError
from app.services.discovery.sources.jsearch import (
    JSearchAuthError,
    JSearchError,
    JSearchQuotaError,
    JSearchTransientError,
)
from app.services.discovery.sources.lever import LeverError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/discover", tags=["discovery"])

_NOT_FOUND_DETAIL = "Discovery resource not found"

# Fetches hit JSearch (paid) and queue background scoring/embedding. Cap is
# generous for one operator running ad-hoc refreshes but limits blast radius
# if a key leaks. Keyed on user.id, not IP, so users behind one NAT don't
# share a budget. Defaults (30 / 5 min) live in Settings so an operator can
# lower them without code changes. In-memory per process and the API runs
# 2 uvicorn workers, so the effective budget is up to ~2x.
_REFRESH_LIMITER = RateLimiter(
    max_attempts=settings.discovery_refresh_rate_limit_threshold,
    window_seconds=settings.discovery_refresh_rate_limit_window_seconds,
)


# ---------------------------------------------------------------------------
# Saved-search CRUD
# ---------------------------------------------------------------------------


@router.post(
    "/sources",
    response_model=DiscoverySourceResponse,
    status_code=201,
)
async def create_source(
    payload: DiscoverySourceCreate,
    user: User = Depends(current_active_user),
) -> DiscoverySourceResponse:
    """Create a new active saved search for the caller.

    Status codes:
    - 201 — source created
    - 409 — an active source with the same kind + name already exists for this user
    - 422 — invalid payload (bad source kind, config validation failure, etc.)
    """
    try:
        src = await discovery_source_service.create_source(
            user_id=user.id,
            source=payload.source,
            name=payload.name,
            config=payload.config,
            fetch_interval_minutes=payload.fetch_interval_minutes,
        )
    except DiscoverySourceNameConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return DiscoverySourceResponse.model_validate(src)


@router.get(
    "/sources",
    response_model=list[DiscoverySourceResponse],
)
async def list_sources(
    include_inactive: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> list[DiscoverySourceResponse]:
    rows = await discovery_source_service.list_sources(
        db, user.id, include_inactive=include_inactive,
    )
    return [DiscoverySourceResponse.model_validate(r) for r in rows]


@router.patch(
    "/sources/{source_id}",
    response_model=DiscoverySourceResponse,
)
async def patch_source(
    source_id: uuid.UUID,
    payload: DiscoverySourcePatch,
    user: User = Depends(current_active_user),
) -> DiscoverySourceResponse:
    """Partially update a saved search (frequency, name, or active state).

    Status codes:
    - 200 — updated source returned
    - 404 — source not found or doesn't belong to caller
    - 409 — the result would clash with another active source of the same kind + name
    - 422 — invalid payload (out-of-range interval, no fields provided, etc.)
    """
    try:
        src = await discovery_source_service.update_source(
            source_id,
            user.id,
            fetch_interval_minutes=payload.fetch_interval_minutes,
            name=payload.name,
            is_active=payload.is_active,
            config=payload.config,
        )
    except DiscoverySourceNameConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if src is None:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    return DiscoverySourceResponse.model_validate(src)


@router.delete(
    "/sources/{source_id}",
    status_code=204,
)
async def deactivate_source(
    source_id: uuid.UUID,
    user: User = Depends(current_active_user),
) -> None:
    ok = await discovery_source_service.deactivate_source(source_id, user.id)
    if not ok:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)


# ---------------------------------------------------------------------------
# Trigger a fetch
# ---------------------------------------------------------------------------


@router.post(
    "/sources/{source_id}/refresh",
    response_model=DiscoveryFetchResultResponse,
    status_code=200,
)
async def refresh_source(
    source_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    user: User = Depends(current_active_user),
) -> DiscoveryFetchResultResponse:
    """Trigger one fetch cycle for the saved search.

    Status codes:
    - 200 — fetch completed (status field tells you success/partial/error)
    - 404 — source not found or doesn't belong to caller
    - 409 — source is deactivated
    - 429 — per-user rate limit (30 / 5 min) OR the JSearch RapidAPI plan's
            monthly quota is exhausted (distinct, actionable detail)
    - 502 — adapter failure: transient after retries, a rejected request, a bad
            response, or a Greenhouse/Lever board that can't be read
    - 500 — the search ran but its postings couldn't be saved
    - 503 — JSEARCH_API_KEY not configured (or invalid)
    - 501 — no adapter for this source kind (shouldn't happen; defensive)
    """
    check_user_rate_limit(user.id, _REFRESH_LIMITER)

    try:
        result = await discovery_fetch_service.fetch_source(
            user.id, source_id,
        )
    except DiscoverySourceNotFoundError:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    except DiscoverySourceInactiveError:
        raise HTTPException(
            status_code=409, detail="Source is deactivated",
        )
    except DiscoveryUnsupportedSourceError as exc:
        logger.error("Discovery refresh: %s source_id=%s", exc, source_id)
        raise HTTPException(status_code=501, detail=DISCOVERY_SOURCE_UNSUPPORTED_DETAIL) from exc
    except JSearchAuthError as exc:
        raise HTTPException(
            status_code=503,
            detail=(
                "JSearch API key is not configured or is invalid — "
                "set JSEARCH_API_KEY in the backend environment"
            ),
        ) from exc
    except JSearchQuotaError as exc:
        # Monthly RapidAPI quota spent (or throttled beyond a single
        # fetch's wait). 429 with the adapter's actionable detail string —
        # the same message the fetch service persisted as the source's
        # last_error_message, so the saved-search row and the HTTP reply
        # agree.
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except JSearchTransientError as exc:
        logger.warning("Discovery refresh: JSearch unavailable source_id=%s", source_id, exc_info=True)
        raise HTTPException(status_code=502, detail=DISCOVERY_UPSTREAM_UNAVAILABLE_DETAIL) from exc
    except DiscoveryPersistenceError as exc:
        # The fetch service has logged and recorded the cause.
        raise HTTPException(status_code=500, detail=stored_failure_message(exc)) from exc
    except DiscoveryFetchError as exc:
        logger.error("Discovery refresh failed: source_id=%s", source_id, exc_info=True)
        raise HTTPException(status_code=502, detail=DISCOVERY_FETCH_FAILED_DETAIL) from exc
    except (JSearchError, GreenhouseError, LeverError) as exc:
        # Every other adapter failure: the reply says what the saved search's row says.
        logger.error("Discovery refresh failed: source_id=%s", source_id, exc_info=True)
        raise HTTPException(status_code=502, detail=stored_failure_message(exc)) from exc

    # Phase C: kick off scoring of the freshly-fetched postings as a
    # background task so /refresh returns immediately. The frontend
    # polls /discover and watches scores fill in. The task uses its
    # own DB session; failures are logged + swallowed.
    #
    # PR 4a: also embed the freshly-fetched postings on a separate
    # background task so PR 4b's two-stage scoring has vectors to
    # rank by. Today (4a) the embeddings are written but unread;
    # the embed task is intentionally independent of the scoring task
    # so a future PR can re-order them (embed → rank → score) without
    # touching the route layer.
    if result.get("new_count", 0) > 0:
        background_tasks.add_task(
            discovery_embedding_service.embed_pending_for_user_background,
            user.id,
        )
        background_tasks.add_task(
            discovery_score_service.score_user_inbox, user.id,
        )

    return DiscoveryFetchResultResponse(**result)


# ---------------------------------------------------------------------------
# Discovered-jobs surface
# ---------------------------------------------------------------------------


@router.get(
    "",
    response_model=DiscoveredJobListResponse,
)
async def list_discovered(
    state: DiscoveredJobState = Query(default="inbox"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    source_id: uuid.UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> DiscoveredJobListResponse:
    page = await discovery_inbox_service.list_discovered_page(
        db, user.id, state=state, limit=limit, offset=offset, source_id=source_id,
    )

    return DiscoveredJobListResponse(
        items=[
            to_discovered_job_response(job, source_id, page.known_connections.get(job.id, 0))
            for job, source_id in page.rows
        ],
        total=page.total,
        has_more=offset + len(page.rows) < page.total,
        state=state,
        scored_count=page.scored_count,
        total_count=page.total_count,
    )


_TRIAGE_CONFLICTS = (
    DiscoveredJobAlreadyAppliedError, DiscoveredJobDuplicateError, DiscoveredJobNoLongerListedError,
)


def _triage_conflict(
    exc: DiscoveredJobAlreadyAppliedError | DiscoveredJobDuplicateError | DiscoveredJobNoLongerListedError,
) -> HTTPException:
    """The coded 409 for a refused Dismiss / Save / Restore (see discovered_job_conflicts)."""
    if isinstance(exc, DiscoveredJobDuplicateError):
        code, message = DUPLICATE_CODE, DUPLICATE_MESSAGE
    elif isinstance(exc, DiscoveredJobNoLongerListedError):
        code, message = NO_LONGER_LISTED_CODE, NO_LONGER_LISTED_MESSAGE
    else:
        code, message = ALREADY_APPLIED_CODE, ALREADY_APPLIED_MESSAGE
    return HTTPException(status_code=409, detail={"code": code, "message": message})


@router.post(
    "/{job_id}/dismiss",
    status_code=204,
)
async def dismiss_job(
    job_id: uuid.UUID,
    payload: DiscoveredJobDismissRequest | None = None,
    user: User = Depends(current_active_user),
) -> None:
    """Dismiss a discovered job. Optional ``reason`` is captured as a
    teaching signal for future scoring.

    Status codes:
    - 204 — dismissed
    - 404 — job not found / belongs to a different user
    - 409 ``DISCOVERED_JOB_ALREADY_APPLIED`` — job is already an application
    """
    reason = payload.reason if payload else None
    try:
        ok = await discovery_inbox_service.dismiss_discovered(
            job_id, user.id, reason=reason,
        )
    except DiscoveredJobAlreadyAppliedError as exc:
        raise _triage_conflict(exc) from exc
    if not ok:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)


@router.post(
    "/{job_id}/undo-dismiss",
    status_code=204,
)
async def undo_dismiss_job(
    job_id: uuid.UUID,
    user: User = Depends(current_active_user),
) -> None:
    """Reverse a dismiss, returning the job to the inbox.

    Status codes:
    - 204 — dismiss reversed successfully
    - 404 — the Dismissed view doesn't list the job (not found, another user's,
      not dismissed, expired/closed, or an application)
    - 409 ``DISCOVERED_JOB_DUPLICATE`` — its twin from another source is in Discover
    - 409 ``DISCOVERED_JOB_NO_LONGER_LISTED`` — that twin has expired or closed
    - 409 ``DISCOVERED_JOB_ALREADY_APPLIED`` — its twin is already an application
    """
    try:
        ok = await discovery_inbox_service.undo_dismiss_for_user(job_id, user.id)
    except _TRIAGE_CONFLICTS as exc:
        raise _triage_conflict(exc) from exc
    if not ok:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)


@router.post(
    "/{job_id}/save",
    status_code=204,
)
async def save_job(
    job_id: uuid.UUID,
    user: User = Depends(current_active_user),
) -> None:
    """Keep a discovered job for later.

    Status codes:
    - 204 — saved
    - 404 — job not found / belongs to a different user
    - 409 ``DISCOVERED_JOB_ALREADY_APPLIED`` — job (or its twin) is already an application
    - 409 ``DISCOVERED_JOB_DUPLICATE`` — a dismissed job whose twin from another
      source is in Discover
    - 409 ``DISCOVERED_JOB_NO_LONGER_LISTED`` — that twin has expired or closed
    """
    try:
        ok = await discovery_inbox_service.save_discovered(job_id, user.id)
    except _TRIAGE_CONFLICTS as exc:
        raise _triage_conflict(exc) from exc
    if not ok:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)


@router.post(
    "/{job_id}/promote",
    response_model=ApplicationResponse,
    status_code=201,
)
async def promote_job(
    job_id: uuid.UUID,
    user: User = Depends(current_active_user),
) -> ApplicationResponse:
    """Convert a discovered job into a tracked Application.

    Idempotent — a second call for the same discovered_job returns the
    existing application instead of creating a duplicate. A dismissed job
    whose twin from another source holds its slot promotes the twin and links
    both to the application.

    Status codes:
    - 201 — Application created (or returned existing one)
    - 404 — discovered_job not found / not owned by caller
    """
    try:
        application = await discovery_promote_service.promote_discovered_job(
            user.id, job_id,
        )
    except DiscoveryPromoteError:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    return ApplicationResponse.model_validate(application)
