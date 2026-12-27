"""Learner feedback on tutor output.

    POST /feedback/corrections   flag one correction as wrong -> 204

The turn must be the caller's and the index must name a real correction in it
(404 ``correction_not_found`` otherwise, with no way to tell the two apart).
Reports are logged by id only; see services/tutor/correction_report_service.py.
Auth (active + verified) is attached at the ROUTER level.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_active_user
from app.core.rate_limit import check_user_rate_limit, report_limiter
from app.db.session import get_db
from app.models.user.user import User
from app.schemas.tutor.feedback_schemas import CorrectionReportRequest
from app.services.tutor import correction_report_service
from app.services.tutor.correction_report_service import CorrectionNotFoundError

router = APIRouter(
    prefix="/feedback",
    tags=["feedback"],
    dependencies=[Depends(current_active_user)],
)


@router.post("/corrections", status_code=204)
async def report_correction(
    payload: CorrectionReportRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> Response:
    check_user_rate_limit(user.id, report_limiter)
    try:
        await correction_report_service.report_correction(
            db, user.id, payload.turn_id, payload.correction_index,
        )
    except CorrectionNotFoundError as exc:
        raise HTTPException(status_code=404, detail=exc.code) from exc
    return Response(status_code=204)
