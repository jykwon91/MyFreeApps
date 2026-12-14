"""``/applications/{id}/contacts``, kept for installed phone builds.

The website and newer builds use ``/people``. Remove this module, its service,
its two schemas and ``contacts`` on the application detail response once no
installed phone build from before people-first outreach is left in use.
"""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Response

from app.core.auth import current_active_user
from app.models.user.user import User
from app.schemas.application.application_contact_create_request import ApplicationContactCreateRequest
from app.schemas.application.application_contact_response import ApplicationContactResponse
from app.services.people import application_contact_service

router = APIRouter()


@router.post(
    "/applications/{application_id}/contacts",
    response_model=ApplicationContactResponse,
    status_code=201,
)
async def create_application_contact(
    application_id: uuid.UUID,
    payload: ApplicationContactCreateRequest,
    user: User = Depends(current_active_user),
) -> ApplicationContactResponse:
    """404 if the application is missing or another user's."""
    contact = await application_contact_service.create_application_contact(
        user.id, application_id, payload,
    )
    if contact is None:
        raise HTTPException(status_code=404, detail="Application not found")
    return ApplicationContactResponse.model_validate(contact)


@router.delete("/applications/{application_id}/contacts/{contact_id}", status_code=204)
async def delete_application_contact(
    application_id: uuid.UUID,
    contact_id: uuid.UUID,
    user: User = Depends(current_active_user),
) -> Response:
    """404 unless the person is the caller's and saved against this application."""
    deleted = await application_contact_service.delete_application_contact(
        user.id, application_id, contact_id,
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Contact not found")
    return Response(status_code=204)
