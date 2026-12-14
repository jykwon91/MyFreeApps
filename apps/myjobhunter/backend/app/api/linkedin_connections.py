"""HTTP routes for the user's imported LinkedIn connections.

Every operation is scoped to the caller, so another user's row is a 404.
"""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from platform_shared.core.capped_upload import read_upload_or_reject
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import linkedin_connection_messages as messages
from app.core.auth import current_active_user, released_active_user
from app.core.linkedin_connection_limits import CONNECTIONS_UPLOAD_MAX_BYTES
from app.core.rate_limit import RateLimiter, check_user_rate_limit
from app.db.session import get_db
from app.models.user.user import User
from app.schemas.people.linkedin_connection_list_response import LinkedInConnectionListResponse
from app.schemas.people.linkedin_import_response import LinkedInImportResponse
from app.schemas.people.linkedin_summary_response import LinkedInSummaryResponse
from app.schemas.people.linkedin_track_request import LinkedInTrackRequest
from app.schemas.people.person_response import PersonResponse
from app.services.people import connection_tracking_service, linkedin_connection_service
from app.services.people.connections_file_error import ConnectionsFileError
from app.services.people.invalid_person_field_error import InvalidPersonFieldError

router = APIRouter()

# 10 / 5 min per user: each import parses and rewrites thousands of rows.
_IMPORT_LIMITER = RateLimiter(max_attempts=10, window_seconds=300)


@router.post("/linkedin-connections/import", response_model=LinkedInImportResponse)
async def import_connections(
    file: UploadFile = File(...),
    user: User = Depends(released_active_user),
) -> LinkedInImportResponse:
    """Replace the caller's connections with those in ``Connections.csv`` or the export zip."""
    check_user_rate_limit(user.id, _IMPORT_LIMITER)
    content = await read_upload_or_reject(
        file, CONNECTIONS_UPLOAD_MAX_BYTES, status_code=413, detail=messages.TOO_LARGE,
    )
    try:
        return await linkedin_connection_service.import_connections(user.id, file.filename or "", content)
    except ConnectionsFileError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.get("/linkedin-connections/summary", response_model=LinkedInSummaryResponse)
async def get_summary(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> LinkedInSummaryResponse:
    return await linkedin_connection_service.get_summary(db, user.id)


@router.delete("/linkedin-connections", status_code=204)
async def delete_connections(user: User = Depends(current_active_user)) -> Response:
    await linkedin_connection_service.delete_connections(user.id)
    return Response(status_code=204)


@router.get("/companies/{company_id}/connections", response_model=LinkedInConnectionListResponse)
async def list_company_connections(
    company_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> LinkedInConnectionListResponse:
    connections = await linkedin_connection_service.list_at_company(db, user.id, company_id)
    if connections is None:
        raise HTTPException(status_code=404, detail="Company not found")
    return LinkedInConnectionListResponse(items=connections, total=len(connections))


@router.post("/linkedin-connections/{connection_id}/track", response_model=PersonResponse, status_code=201)
async def track_connection(
    connection_id: uuid.UUID,
    payload: LinkedInTrackRequest,
    response: Response,
    user: User = Depends(current_active_user),
) -> PersonResponse:
    """Save the connection as a connected person; 200 with the existing one if already saved."""
    try:
        tracked = await connection_tracking_service.track(user.id, connection_id, payload)
    except InvalidPersonFieldError as exc:
        detail = [{"type": "value_error", "loc": ["body", exc.field], "msg": exc.message}]
        raise HTTPException(status_code=422, detail=detail) from exc
    if tracked is None:
        raise HTTPException(status_code=404, detail="Connection not found")
    person, created = tracked
    if not created:
        response.status_code = 200
    return person
