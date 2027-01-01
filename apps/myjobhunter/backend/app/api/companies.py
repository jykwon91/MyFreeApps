"""HTTP routes for the Companies domain.

Phase 1 shipped read-only ``GET /companies`` (returning empty items + a
count). Phase 2.2 ships full CRUD. Phase 4.1 adds research endpoints:

  - ``GET /companies`` — returns the caller's companies.
  - ``GET /companies/{id}`` — single resource read.
  - ``POST /companies`` — create.
  - ``PATCH /companies/{id}`` — partial update.
  - ``DELETE /companies/{id}`` — hard delete (no soft-delete for companies).
  - ``GET  /companies/{id}/research`` — latest research record + sources.
  - ``POST /companies/{id}/research`` — trigger (or re-run) research.

Auth: every endpoint requires an authenticated user via
``current_active_user``. Tenant scoping is mandatory — every operation
scopes the query by ``user.id`` so cross-tenant access yields HTTP 404 with
the same body as a genuine miss.

Companies use HARD delete (no ``deleted_at``) per the data model.
"""
from __future__ import annotations

import logging
import uuid

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Response, status
from platform_shared.extraction import ExtractionError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.ai_failure_http import ai_failure_http_exception
from app.core.auth import current_active_user, released_active_user
from app.core.company_research_messages import TAVILY_NOT_CONFIGURED_DETAIL
from app.api.ai_quota_guard import enforce_ai_quota, refund_ai_quota, require_ai_features
from app.core.ai_quota_constants import AiCallKind
from app.core.rate_limit import RateLimiter, check_user_rate_limit
from app.db.session import get_db
from app.models.user.user import User
from app.schemas.company.company_create_request import CompanyCreateRequest
from app.schemas.company.company_research_request import CompanyResearchRequest
from app.schemas.company.company_research_response import CompanyResearchResponse
from app.schemas.company.company_response import CompanyResponse
from app.schemas.company.company_update_request import CompanyUpdateRequest
from app.services.company import company_service
from app.services.company import company_research_precheck, company_research_service
from app.services.company.company_service import (
    CompanyHasApplicationsError,
    DuplicatePrimaryDomainError,
)
from app.services.company.research_already_running_error import ResearchAlreadyRunningError
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.integrations.tavily_service import TavilyNotConfiguredError

logger = logging.getLogger(__name__)

router = APIRouter()

_NOT_FOUND_DETAIL = "Company not found"
_RESEARCH_NOT_FOUND_DETAIL = "No research has been run for this company yet"
_RESEARCH_ALREADY_RUNNING_DETAIL = "Research for this company is already running"

# Per-user limits for research runs. Each run is the most expensive call in the
# app: two Tavily searches plus a Claude synthesis, 10-30 s synchronous. A
# legitimate operator researches a company per application or re-runs one
# occasionally; 10 / 5 min matches the JD URL extractor (outbound fetch +
# Claude) and is tighter than analyze (30) because every call also spends
# Tavily credits. The hourly cap bounds a client that paces itself just under
# the short window all day. Counts live in process memory and the API runs
# 2 uvicorn workers, so the effective budget is up to ~2x these numbers.
_RESEARCH_LIMITER_PER_5_MIN = RateLimiter(max_attempts=10, window_seconds=300)
_RESEARCH_LIMITER_PER_HOUR = RateLimiter(max_attempts=30, window_seconds=3600)


@router.get("/companies")
async def list_companies(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
    name_search: str | None = Query(
        default=None,
        description="Case-insensitive substring filter on company name",
    ),
) -> dict:
    """Return the caller's companies.

    Response shape: ``{"items": [CompanyResponse...], "total": int}``.

    Optional ``?name_search=<string>`` filters by case-insensitive name
    substring.  Empty or whitespace-only values are treated as no filter.
    """
    items = await company_service.list_companies(db, user.id, name_search=name_search)
    return {
        "items": [CompanyResponse.model_validate(c).model_dump(mode="json") for c in items],
        "total": len(items),
    }


@router.get("/companies/{company_id}", response_model=CompanyResponse)
async def get_company(
    company_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> CompanyResponse:
    """Return a single Company iff it belongs to the caller."""
    company = await company_service.get_company(db, user.id, company_id)
    if company is None:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    return CompanyResponse.model_validate(company)


@router.post("/companies", response_model=CompanyResponse, status_code=201)
async def create_company(
    payload: CompanyCreateRequest,
    user: User = Depends(current_active_user),
) -> CompanyResponse:
    """Create a new Company scoped to the caller.

    Returns HTTP 409 if ``primary_domain`` collides with the caller's
    existing companies (case-insensitive UNIQUE). All other validation
    failures surface as HTTP 422 via the Pydantic schema.
    """
    try:
        company = await company_service.create_company(user.id, payload)
    except DuplicatePrimaryDomainError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return CompanyResponse.model_validate(company)


@router.patch("/companies/{company_id}", response_model=CompanyResponse)
async def update_company(
    company_id: uuid.UUID,
    payload: CompanyUpdateRequest,
    user: User = Depends(current_active_user),
) -> CompanyResponse:
    """Apply a partial update to a Company.

    Returns 404 if the company is missing OR belongs to another user —
    callers cannot distinguish the two cases (no existence leak).
    Returns 409 if ``primary_domain`` collides with another of the caller's
    companies (case-insensitive UNIQUE).
    """
    try:
        company = await company_service.update_company(user.id, company_id, payload)
    except DuplicatePrimaryDomainError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if company is None:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    return CompanyResponse.model_validate(company)


@router.delete("/companies/{company_id}", status_code=204)
async def delete_company(
    company_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    user: User = Depends(current_active_user),
) -> Response:
    """Hard-delete a Company.

    Returns 404 if the company does not exist or belongs to another user.
    Returns 409 ``{"code": "COMPANY_HAS_APPLICATIONS", "message", "application_count"}``
    when live applications still reference the company —
    ``applications.company_id`` is ON DELETE RESTRICT, so applications keep their
    company. Soft-deleted applications don't block: they are permanently removed
    with the company, and so are its research records.
    """
    try:
        after_commit = await company_service.delete_company(user.id, company_id)
    except CompanyHasApplicationsError as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "COMPANY_HAS_APPLICATIONS",
                "message": (
                    f"This company still has {exc.application_count} "
                    f"application{'' if exc.application_count == 1 else 's'} "
                    "linked to it, so it can't be deleted."
                ),
                "application_count": exc.application_count,
            },
        ) from exc
    if after_commit is None:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    background_tasks.add_task(after_commit)
    return Response(status_code=204)


# ---------------------------------------------------------------------------
# Research sub-resource
# ---------------------------------------------------------------------------


@router.get(
    "/companies/{company_id}/research",
    response_model=CompanyResearchResponse,
    summary="Get latest company research",
)
async def get_company_research(
    company_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> CompanyResearchResponse:
    """Return the most recent research record and its sources for a company.

    Returns 404 when:
    - The company does not exist or belongs to another user.
    - No research has been run for this company yet.

    Use ``POST /companies/{id}/research`` to trigger the first research run.
    """
    try:
        research = await company_research_service.get_research(
            db, company_id=company_id, user_id=user.id
        )
        if research is None:
            raise HTTPException(status_code=404, detail=_RESEARCH_NOT_FOUND_DETAIL)
        return CompanyResearchResponse.model_validate(research)
    except HTTPException:
        raise
    except Exception as exc:
        # Without this fallback, an uncaught exception in get_research or
        # model_validate falls through to FastAPI's default handler which
        # returns a typeless 500 with no JSON detail — the operator can
        # only see "Internal Server Error" in DevTools.
        logger.exception(
            "GET company research failed: company_id=%s",
            company_id,
        )
        # Surface only the exception *type* — never the raw message — so a
        # DB IntegrityError (SQL/schema fragments), KeyError, or library
        # internal isn't disclosed to the client (CWE-209). The full detail
        # is in the logged traceback above.
        raise HTTPException(
            status_code=500,
            detail=f"Failed to load research: {type(exc).__name__}",
        ) from exc


@router.post(
    "/companies/{company_id}/research",
    response_model=CompanyResearchResponse,
    status_code=status.HTTP_200_OK,
    summary="Trigger or re-run company research",
)
async def trigger_company_research(
    company_id: uuid.UUID,
    _payload: CompanyResearchRequest = CompanyResearchRequest(),  # noqa: B008
    user: User = Depends(released_active_user),
) -> CompanyResearchResponse:
    """Run Tavily + Claude research for a company and return the result.

    This is a synchronous call — it may take 10-30 seconds while we fetch
    search results and synthesise them with Claude. No database connection
    is held while it waits.

    Rate limited per user (10 / 5 min, 30 / hour); 429 when exceeded. A missing company (404)
    or a run in flight (409) is refused before the limiter and any charge; a race lost at the
    claim, or a failure before Claude, hands the charge back.

    Returns 404 if the company does not exist, belongs to another user, or
    was deleted while its research ran.
    Returns 409 if a run for this company is already in flight.
    Returns 503 if the Tavily API key is not configured.
    Returns 502 if the Anthropic API call fails (our own copy as the detail,
    with Retry-After when the failure is temporary).
    Returns 200 with the populated research record on success.
    """
    require_ai_features(user)
    # Cheap reads first, before the rate limit and any charge: a missing company or a run already in
    # flight is refused without touching the limiter or the quota.
    try:
        exists = await company_research_precheck.precheck_run(company_id=company_id, user_id=user.id)
    except ResearchAlreadyRunningError as exc:
        raise HTTPException(status_code=409, detail=_RESEARCH_ALREADY_RUNNING_DETAIL) from exc
    if not exists:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    check_user_rate_limit(user.id, _RESEARCH_LIMITER_PER_5_MIN, _RESEARCH_LIMITER_PER_HOUR)
    charge = await enforce_ai_quota(user, AiCallKind.COMPANY_RESEARCH)
    try:
        claim = await company_research_service.claim_run(
            company_id=company_id, user_id=user.id,
        )
        if claim is None:
            await refund_ai_quota(charge)
            raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
        research = await company_research_service.run_claimed_research(claim, budget=charge)
        if research is None:
            # Deleted while the run waited. Refunded only if Claude had not run: the tracker decides.
            await refund_ai_quota(charge)
            raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    except HTTPException:
        raise
    except ResearchAlreadyRunningError as exc:
        await refund_ai_quota(charge)
        raise HTTPException(status_code=409, detail=_RESEARCH_ALREADY_RUNNING_DETAIL) from exc
    except TavilyNotConfiguredError as exc:
        # Refused before any search or Claude call.
        await refund_ai_quota(charge)
        logger.error("Company research failed: %s company_id=%s", exc, company_id)
        raise HTTPException(status_code=503, detail=TAVILY_NOT_CONFIGURED_DETAIL) from exc
    except ExtractionError as exc:
        await refund_ai_quota(charge)  # kept by the tracker: Claude ran
        logger.exception(
            "Company research failed: AI synthesis error company_id=%s kind=%s type=%s",
            company_id, exc.kind, exc.error_type,
        )
        raise ai_failure_http_exception(exc.kind) from exc
    except ValueError as exc:
        await refund_ai_quota(charge)  # kept by the tracker: Claude ran
        logger.exception(
            "Company research failed: unreadable AI reply company_id=%s",
            company_id,
        )
        raise ai_failure_http_exception(None) from exc
    except httpx.HTTPStatusError as exc:
        await refund_ai_quota(charge)
        logger.exception(
            "Company research failed: Tavily HTTP %s company_id=%s",
            exc.response.status_code,
            company_id,
        )
        raise HTTPException(
            status_code=502,
            detail=f"Tavily request failed: {exc.response.status_code}",
        ) from exc
    except httpx.RequestError as exc:
        # Covers ConnectError, ReadTimeout, WriteTimeout, ConnectTimeout, etc.
        # (parent of HTTPStatusError so this handler MUST come after the
        # HTTPStatusError handler above.)
        await refund_ai_quota(charge)
        logger.exception(
            "Company research failed: Tavily network error company_id=%s",
            company_id,
        )
        raise HTTPException(
            status_code=504,
            detail=f"Research service network error: {type(exc).__name__}",
        ) from exc
    except AiQuotaExceeded:
        # The real-spend ceiling refused a search or Claude call after the reservation: the 429 handler answers.
        await refund_ai_quota(charge)
        raise
    except Exception as exc:
        await refund_ai_quota(charge)  # only if Claude had not run: the tracker decides
        # Final safety net — anything else (DB IntegrityError, KeyError,
        # etc.) returned a bare 500 with no detail before. Log + propagate
        # the exception type to the client so the next failure is
        # diagnosable from DevTools alone.
        logger.exception(
            "Company research failed: unexpected error company_id=%s",
            company_id,
        )
        # Type name only — the raw message of an arbitrary exception can leak
        # SQL/schema, file paths, or upstream response bodies to the client
        # (CWE-209). Full detail is in the logged traceback above.
        raise HTTPException(
            status_code=500,
            detail=f"Research failed: {type(exc).__name__}",
        ) from exc

    return CompanyResearchResponse.model_validate(research)
