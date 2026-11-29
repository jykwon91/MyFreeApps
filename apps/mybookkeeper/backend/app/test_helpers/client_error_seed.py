"""Test-only reads and cleanup of client error reports, for the E2E spec of ``POST /errors``.

A spec puts a unique marker in its error's message and finds (then deletes) its reports by it.
"""
from fastapi import APIRouter, HTTPException, Query

from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.system.client_error_report import ClientErrorReport
from app.test_helpers.auth import _require_test_mode
from platform_shared.repositories import client_error_report_repo
from platform_shared.schemas.client_error.client_error_report_read import ClientErrorReportRead

router = APIRouter()

_MARKER_MIN_LENGTH = 8


@router.get("/test/client-error-reports", response_model=list[ClientErrorReportRead])
async def list_client_error_reports(
    message_contains: str = Query(min_length=_MARKER_MIN_LENGTH),
) -> list[ClientErrorReportRead]:
    _require_test_mode()
    async with AsyncSessionLocal() as db:
        reports = await client_error_report_repo.list_with_message_containing(db, ClientErrorReport, message_contains)
    return [ClientErrorReportRead.model_validate(report) for report in reports]


@router.delete("/test/client-error-reports", status_code=204)
async def delete_client_error_reports(
    message_contains: str = Query(min_length=_MARKER_MIN_LENGTH),
) -> None:
    """404 when nothing matched, so a cleanup that misses its rows fails instead of passing silently."""
    _require_test_mode()
    async with unit_of_work() as db:
        deleted = await client_error_report_repo.delete_with_message_containing(db, ClientErrorReport, message_contains)
    if not deleted:
        raise HTTPException(status_code=404, detail="No client error reports matched")
