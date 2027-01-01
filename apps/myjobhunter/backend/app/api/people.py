"""HTTP routes for people: who the user knows, or wants to, at a company.

Every operation is scoped to the caller, so another user's person is a 404.
"""
from __future__ import annotations

import logging
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import AfterValidator
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.ai_failure_http import ai_failure_http_exception
from app.core.auth import current_active_user, released_active_user
from app.api.ai_quota_guard import enforce_ai_quota, refund_ai_quota
from app.core.ai_quota_constants import AiCallKind
from app.core.rate_limit import RateLimiter, check_user_rate_limit
from app.db.session import get_db
from app.models.user.user import User
from app.schemas.people.outreach_draft_request import OutreachDraftRequest
from app.schemas.people.outreach_draft_response import OutreachDraftResponse
from app.schemas.people.person_create_request import PersonCreateRequest
from app.schemas.people.person_field_rules import known_status
from app.schemas.people.person_list_response import PersonListResponse
from app.schemas.people.person_response import PersonResponse
from app.schemas.people.person_update_request import PersonUpdateRequest
from app.services.people import outreach_draft_service, person_service
from app.services.people.duplicate_linkedin_profile_error import DuplicateLinkedInProfileError
from app.services.people.invalid_person_field_error import InvalidPersonFieldError
from app.services.people.outreach_draft_error import OutreachDraftError
from app.services.people.person_changed_error import PersonChangedError

logger = logging.getLogger(__name__)

router = APIRouter()

_NOT_FOUND_DETAIL = "Person not found"

# 20 / 5 min per user: every draft is a paid Claude call.
_DRAFT_LIMITER = RateLimiter(max_attempts=20, window_seconds=300)


def _duplicate(exc: DuplicateLinkedInProfileError) -> HTTPException:
    return HTTPException(
        status_code=409,
        detail={
            "code": "PERSON_ALREADY_SAVED",
            "message": "You've already saved this LinkedIn profile.",
            "existing_id": str(exc.existing_id),
        },
    )


def _changed(exc: PersonChangedError) -> HTTPException:
    return HTTPException(
        status_code=409,
        detail={
            "code": "PERSON_CHANGED",
            "message": "This person was changed since you opened it. Review them and try again.",
            "current": exc.current.model_dump(mode="json"),
        },
    )


# Set once an update without expected_updated_at is logged: older clients send none until they update.
_unversioned_update_logged = False


def _note_unversioned_update() -> None:
    global _unversioned_update_logged
    if _unversioned_update_logged:
        return
    _unversioned_update_logged = True
    logger.info("PATCH /people/{id} without expected_updated_at: applied unconditionally (an older client)")


def _invalid(exc: InvalidPersonFieldError) -> HTTPException:
    # The shape of a schema error, so the forms put it under the same field.
    return HTTPException(
        status_code=422,
        detail=[{"type": "value_error", "loc": ["body", exc.field], "msg": exc.message}],
    )


@router.get("/people", response_model=PersonListResponse)
async def list_people(
    company_id: uuid.UUID | None = None,
    application_id: uuid.UUID | None = None,
    status: Annotated[str | None, Query(), AfterValidator(known_status)] = None,
    due: bool = False,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> PersonListResponse:
    people = await person_service.list_people(
        db, user.id,
        company_id=company_id, application_id=application_id, status=status, due=due,
    )
    return PersonListResponse(items=people, total=len(people))


@router.post("/people", response_model=PersonResponse, status_code=201)
async def create_person(
    payload: PersonCreateRequest,
    user: User = Depends(current_active_user),
) -> PersonResponse:
    try:
        person = await person_service.create_person(user.id, payload)
    except DuplicateLinkedInProfileError as exc:
        raise _duplicate(exc) from exc
    except InvalidPersonFieldError as exc:
        raise _invalid(exc) from exc
    return person


@router.get("/people/{person_id}", response_model=PersonResponse)
async def get_person(
    person_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> PersonResponse:
    person = await person_service.get_person(db, user.id, person_id)
    if person is None:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    return person


@router.patch("/people/{person_id}", response_model=PersonResponse)
async def update_person(
    person_id: uuid.UUID,
    payload: PersonUpdateRequest,
    user: User = Depends(current_active_user),
) -> PersonResponse:
    if payload.expected_updated_at is None:
        _note_unversioned_update()
    try:
        person = await person_service.update_person(user.id, person_id, payload)
    except PersonChangedError as exc:
        raise _changed(exc) from exc
    except DuplicateLinkedInProfileError as exc:
        raise _duplicate(exc) from exc
    except InvalidPersonFieldError as exc:
        raise _invalid(exc) from exc
    if person is None:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    return person


@router.post("/people/{person_id}/draft", response_model=OutreachDraftResponse)
async def draft_message(
    person_id: uuid.UUID,
    payload: OutreachDraftRequest,
    user: User = Depends(released_active_user),
) -> OutreachDraftResponse:
    """Draft a connection note or follow-up and save it on the person. Sends nothing."""
    check_user_rate_limit(user.id, _DRAFT_LIMITER)
    charge = await enforce_ai_quota(user, AiCallKind.OUTREACH_DRAFT)
    try:
        draft = await outreach_draft_service.draft_message(user.id, person_id, payload, budget=charge)
    except InvalidPersonFieldError as exc:
        await refund_ai_quota(charge)
        raise _invalid(exc) from exc
    except OutreachDraftError as exc:
        raise ai_failure_http_exception(exc.kind) from exc
    if draft is None:
        await refund_ai_quota(charge)
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    return draft


@router.delete("/people/{person_id}", status_code=204)
async def delete_person(
    person_id: uuid.UUID,
    user: User = Depends(current_active_user),
) -> Response:
    if not await person_service.delete_person(user.id, person_id):
        raise HTTPException(status_code=404, detail=_NOT_FOUND_DETAIL)
    return Response(status_code=204)
