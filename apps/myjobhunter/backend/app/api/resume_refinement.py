"""Resume-refinement API.

Endpoints:

POST   /resume-refinement/sessions                          start a new session (returns status=preparing)
POST   /resume-refinement/sessions/{id}/retry-preparation   re-queue a failed preparation
GET    /resume-refinement/sessions                          list user's sessions
GET    /resume-refinement/sessions/{id}                     read session state
POST   /resume-refinement/sessions/{id}/accept              accept pending proposal
POST   /resume-refinement/sessions/{id}/accept-flagged      apply guard-held proposal ("Use it anyway")
POST   /resume-refinement/sessions/{id}/custom              supply custom rewrite
POST   /resume-refinement/sessions/{id}/alternative         regenerate same target
POST   /resume-refinement/sessions/{id}/skip                skip current target
POST   /resume-refinement/sessions/{id}/navigate            move the cursor next/prev
POST   /resume-refinement/sessions/{id}/target-from-line    create/jump to a target from a clicked draft line
POST   /resume-refinement/sessions/{id}/complete            mark session done
GET    /resume-refinement/sessions/{id}/export?format=pdf|docx   download document

All routes require auth and are tenant-scoped on the session ``user_id``.

accept, accept-flagged, custom, alternative and skip take optional
``seen_target_index`` / ``seen_turn_count``: the suggestion the client was showing. When the session
has moved past it they answer a coded 409 (``REFINEMENT_SUGGESTION_CHANGED``)
and change nothing.
"""
from __future__ import annotations

import logging
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.ai_quota_guard import enforce_ai_quota, refund_ai_quota, require_ai_features
from app.core.ai_quota_constants import AiCallKind
from app.core.auth import current_active_user, released_active_user
from app.core.rate_limit import RateLimiter, check_user_rate_limit
from app.core.resume_refinement_conflicts import (
    SUGGESTION_CHANGED_CODE,
    SUGGESTION_CHANGED_MESSAGE,
)
from app.core.resume_export_messages import RESUME_EXPORT_FAILED_MESSAGE
from app.db.session import get_db
from app.models.user.user import User
from app.schemas.resume_refinement.session import (
    NavigateRequest,
    SessionStartRequest,
    SessionWithTurnsRead,
    TargetFromLineRequest,
    TurnAcceptRequest,
    TurnAlternativeRequest,
    TurnCustomRequest,
    TurnSkipRequest,
)
from app.services.resume_refinement import session_service
from app.services.resume_refinement.errors import (
    NoMoreTargets,
    NoPendingProposal,
    SessionNotActive,
    SessionNotFound,
    SourceJobNotFound,
    SourceJobNotReady,
    SuggestionChanged,
)
from app.services.resume_refinement.export_service import (
    ExportFidelityError,
    export_resume,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/resume-refinement", tags=["resume-refinement"])

# Per-user limits. Two tiers because the Claude cost per call differs by ~20x.
# Counts live in process memory and the API runs 2 uvicorn workers, so the
# effective budgets are up to ~2x the numbers below.
#
# Preparing a session (start / retry-preparation) queues the critique pass plus
# a prefetched rewrite for EVERY improvement target: 1-2 minutes of Claude
# calls per session. A legitimate user starts a session per resume, plus an
# occasional "Try again" after a failure, so 10 per hour is ample while
# capping a wedged client that retries forever.
_PREPARE_LIMITER = RateLimiter(max_attempts=10, window_seconds=3600)

# Every turn route (accept, accept-flagged, custom, alternative, skip, navigate,
# target-from-line) makes at most one Claude rewrite call. A user reads each
# proposal before acting, so a sustained pace faster than one call per 5 s is
# not human; 60 per 5 minutes allows quick skipping through a session with
# headroom (cache-hit navigation still counts, which is cheap to allow). The
# hourly cap (300, about one call per 12 s sustained) bounds a client that
# paces itself just under the short window all day.
_TURN_LIMITER_PER_5_MIN = RateLimiter(max_attempts=60, window_seconds=300)
_TURN_LIMITER_PER_HOUR = RateLimiter(max_attempts=300, window_seconds=3600)


def _suggestion_changed() -> HTTPException:
    """The coded 409 for an answer to a suggestion the session moved past."""
    return HTTPException(
        status_code=409,
        detail={"code": SUGGESTION_CHANGED_CODE, "message": SUGGESTION_CHANGED_MESSAGE},
    )


@router.post("/sessions", response_model=SessionWithTurnsRead, status_code=201)
async def start_session(
    body: SessionStartRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(released_active_user),
) -> SessionWithTurnsRead:
    """Start a new refinement session from a completed resume upload.

    Returns in well under a second with ``status="preparing"`` — the
    critique + prefetch run in the background worker; poll
    GET /sessions/{id} for the unlock (``status="active"``).
    """
    check_user_rate_limit(user.id, _PREPARE_LIMITER)
    charge = await enforce_ai_quota(user, AiCallKind.PREPARE)
    try:
        session = await session_service.start_session(
            db=db,
            user_id=user.id,
            source_resume_job_id=body.source_resume_job_id,
        )
    except SourceJobNotFound as exc:
        await refund_ai_quota(charge)
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except SourceJobNotReady as exc:
        await refund_ai_quota(charge)
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return SessionWithTurnsRead.model_validate(session)


@router.post(
    "/sessions/{session_id}/retry-preparation",
    response_model=SessionWithTurnsRead,
)
async def retry_preparation(
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(released_active_user),
) -> SessionWithTurnsRead:
    """Re-queue a failed background preparation ("Try again")."""
    check_user_rate_limit(user.id, _PREPARE_LIMITER)
    charge = await enforce_ai_quota(user, AiCallKind.PREPARE)
    try:
        session = await session_service.retry_preparation(
            db=db, user_id=user.id, session_id=session_id,
        )
    except SessionNotFound as exc:
        await refund_ai_quota(charge)
        raise HTTPException(status_code=404, detail="Session not found") from exc
    except SessionNotActive as exc:
        await refund_ai_quota(charge)
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return SessionWithTurnsRead.model_validate(session)


@router.get("/sessions/{session_id}", response_model=SessionWithTurnsRead)
async def get_session(
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> SessionWithTurnsRead:
    try:
        session = await session_service.get_session_state(
            db=db, user_id=user.id, session_id=session_id,
        )
    except SessionNotFound as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc
    return SessionWithTurnsRead.model_validate(session)


@router.post("/sessions/{session_id}/accept", response_model=SessionWithTurnsRead)
async def accept_pending(
    session_id: uuid.UUID,
    body: TurnAcceptRequest | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(released_active_user),
) -> SessionWithTurnsRead:
    require_ai_features(user)
    check_user_rate_limit(
        user.id, _TURN_LIMITER_PER_5_MIN, _TURN_LIMITER_PER_HOUR,
    )
    seen = body or TurnAcceptRequest()
    try:
        session = await session_service.accept_pending(
            db=db,
            user_id=user.id,
            session_id=session_id,
            seen_target_index=seen.seen_target_index,
            seen_turn_count=seen.seen_turn_count,
        )
    except SuggestionChanged as exc:
        raise _suggestion_changed() from exc
    except SessionNotFound as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc
    except SessionNotActive as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except NoPendingProposal as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return SessionWithTurnsRead.model_validate(session)


@router.post("/sessions/{session_id}/accept-flagged", response_model=SessionWithTurnsRead)
async def accept_flagged(
    session_id: uuid.UUID,
    body: TurnAcceptRequest | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(released_active_user),
) -> SessionWithTurnsRead:
    """Apply a guard-held proposal after explicit user confirmation.

    The flagged phrases become session-level confirmed facts so the
    guard never re-flags them; the held proposal is applied to the
    draft exactly like a normal accept.
    """
    require_ai_features(user)
    check_user_rate_limit(
        user.id, _TURN_LIMITER_PER_5_MIN, _TURN_LIMITER_PER_HOUR,
    )
    seen = body or TurnAcceptRequest()
    try:
        session = await session_service.accept_flagged(
            db=db,
            user_id=user.id,
            session_id=session_id,
            seen_target_index=seen.seen_target_index,
            seen_turn_count=seen.seen_turn_count,
        )
    except SuggestionChanged as exc:
        raise _suggestion_changed() from exc
    except SessionNotFound as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc
    except SessionNotActive as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except NoPendingProposal as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return SessionWithTurnsRead.model_validate(session)


@router.post("/sessions/{session_id}/custom", response_model=SessionWithTurnsRead)
async def supply_custom(
    session_id: uuid.UUID,
    body: TurnCustomRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(released_active_user),
) -> SessionWithTurnsRead:
    require_ai_features(user)
    check_user_rate_limit(
        user.id, _TURN_LIMITER_PER_5_MIN, _TURN_LIMITER_PER_HOUR,
    )
    try:
        session = await session_service.accept_custom(
            db=db,
            user_id=user.id,
            session_id=session_id,
            user_text=body.user_text,
            seen_target_index=body.seen_target_index,
            seen_turn_count=body.seen_turn_count,
        )
    except SuggestionChanged as exc:
        raise _suggestion_changed() from exc
    except SessionNotFound as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc
    except SessionNotActive as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except NoMoreTargets as exc:
        raise HTTPException(status_code=409, detail="No remaining targets to rewrite") from exc
    return SessionWithTurnsRead.model_validate(session)


@router.post("/sessions/{session_id}/alternative", response_model=SessionWithTurnsRead)
async def request_alternative(
    session_id: uuid.UUID,
    body: TurnAlternativeRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(released_active_user),
) -> SessionWithTurnsRead:
    require_ai_features(user)
    check_user_rate_limit(
        user.id, _TURN_LIMITER_PER_5_MIN, _TURN_LIMITER_PER_HOUR,
    )
    try:
        session = await session_service.request_alternative(
            db=db,
            user_id=user.id,
            session_id=session_id,
            hint=body.hint,
            seen_target_index=body.seen_target_index,
            seen_turn_count=body.seen_turn_count,
        )
    except SuggestionChanged as exc:
        raise _suggestion_changed() from exc
    except SessionNotFound as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc
    except SessionNotActive as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except NoMoreTargets as exc:
        raise HTTPException(status_code=409, detail="No remaining targets to rewrite") from exc
    return SessionWithTurnsRead.model_validate(session)


@router.post("/sessions/{session_id}/skip", response_model=SessionWithTurnsRead)
async def skip_target(
    session_id: uuid.UUID,
    body: TurnSkipRequest | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(released_active_user),
) -> SessionWithTurnsRead:
    require_ai_features(user)
    check_user_rate_limit(
        user.id, _TURN_LIMITER_PER_5_MIN, _TURN_LIMITER_PER_HOUR,
    )
    seen = body or TurnSkipRequest()
    try:
        session = await session_service.skip_target(
            db=db,
            user_id=user.id,
            session_id=session_id,
            seen_target_index=seen.seen_target_index,
            seen_turn_count=seen.seen_turn_count,
        )
    except SuggestionChanged as exc:
        raise _suggestion_changed() from exc
    except SessionNotFound as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc
    except SessionNotActive as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return SessionWithTurnsRead.model_validate(session)


@router.post("/sessions/{session_id}/navigate", response_model=SessionWithTurnsRead)
async def navigate(
    session_id: uuid.UUID,
    body: NavigateRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(released_active_user),
) -> SessionWithTurnsRead:
    """Browse suggestions without acting on them.

    Moves ``target_index`` forward or backward and regenerates the
    pending AI proposal for the new target. The current_draft is
    untouched. 400 when the move would step out of bounds.
    """
    require_ai_features(user)
    check_user_rate_limit(
        user.id, _TURN_LIMITER_PER_5_MIN, _TURN_LIMITER_PER_HOUR,
    )
    try:
        session = await session_service.navigate(
            db=db,
            user_id=user.id,
            session_id=session_id,
            direction=body.direction,
        )
    except SessionNotFound as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc
    except SessionNotActive as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except NoMoreTargets as exc:
        raise HTTPException(status_code=409, detail="No improvement targets to navigate") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return SessionWithTurnsRead.model_validate(session)


@router.post(
    "/sessions/{session_id}/target-from-line",
    response_model=SessionWithTurnsRead,
)
async def create_target_from_line(
    session_id: uuid.UUID,
    body: TargetFromLineRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(released_active_user),
) -> SessionWithTurnsRead:
    """User clicked a draft line to get a suggestion for it.

    Jumps to the matching target when the line already has one
    (deduplicated server-side); otherwise inserts a user-origin target
    after the cursor and generates a proposal on-demand.
    """
    require_ai_features(user)
    check_user_rate_limit(
        user.id, _TURN_LIMITER_PER_5_MIN, _TURN_LIMITER_PER_HOUR,
    )
    try:
        session = await session_service.create_target_from_line(
            db=db,
            user_id=user.id,
            session_id=session_id,
            current_text=body.current_text,
            section=body.section,
        )
    except SessionNotFound as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc
    except SessionNotActive as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return SessionWithTurnsRead.model_validate(session)


@router.post("/sessions/{session_id}/complete", response_model=SessionWithTurnsRead)
async def complete_session(
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> SessionWithTurnsRead:
    try:
        session = await session_service.complete_session(
            db=db, user_id=user.id, session_id=session_id,
        )
    except SessionNotFound as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc
    except SessionNotActive as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return SessionWithTurnsRead.model_validate(session)


@router.get("/sessions/{session_id}/export")
async def export_session(
    session_id: uuid.UUID,
    fmt: Literal["pdf", "docx"] = Query(..., alias="format"),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> Response:
    """Render the current draft to PDF or DOCX and return it as a download."""
    try:
        session = await session_service.get_session_state(
            db=db, user_id=user.id, session_id=session_id,
        )
    except SessionNotFound as exc:
        raise HTTPException(status_code=404, detail="Session not found") from exc

    draft = session.current_draft or ""
    if not draft.strip():
        raise HTTPException(status_code=409, detail="Session draft is empty")

    try:
        data = await export_resume(draft, fmt)
    except ExportFidelityError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"export_fidelity_check_failed: {exc.missing_facts[:5]}",
        ) from exc
    except RuntimeError as exc:
        logger.exception("Resume export failed: session_id=%s format=%s", session_id, fmt)
        raise HTTPException(status_code=502, detail=RESUME_EXPORT_FAILED_MESSAGE) from exc

    media_type = (
        "application/pdf"
        if fmt == "pdf"
        else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    filename = f"resume.{fmt}"
    return Response(
        content=data,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
        },
    )
