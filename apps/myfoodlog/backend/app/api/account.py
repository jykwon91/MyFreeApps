"""User self-service account management endpoints.

DELETE /users/me        -- shared platform account deletion (three-factor confirm).
GET    /users/me/export -- app-specific data export (JSON, or ?format=zip: export.json plus every photo).

Mounted BEFORE the fastapi-users users router in ``app.main`` so that
``DELETE /users/me`` is matched here rather than fastapi-users'
``DELETE /users/{id}``.
"""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import JSONResponse, StreamingResponse
from platform_shared.core.storage import StorageClient
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.api.account_deletion_router import (
    build_account_deletion_router,
)

from app.core.auth import current_active_user, get_user_manager
from app.core.export_slots import export_slots
from app.core.food_log_constants import EXPORT_RETRY_AFTER_SECONDS
from app.core.rate_limit import check_export_rate_limit
from app.core.storage import get_storage
from app.db.session import get_db, unit_of_work
from app.models.user.user import User
from app.services.user import account_service, export_archive
from app.services.user import totp_service

router = APIRouter(tags=["account"])


async def _verify_totp_late_lookup(db, user_id, code):
    """Late-bound TOTP verifier so tests patching the underlying service take effect."""
    return await totp_service.verify_totp_code(db, user_id, code)


router.include_router(
    build_account_deletion_router(
        current_active_user=current_active_user,
        get_user_manager=get_user_manager,
        get_db_dependency=get_db,
        verify_totp_step_up=_verify_totp_late_lookup,
        # Lambda for late lookup so tests patching `unit_of_work` take effect.
        unit_of_work_factory=lambda: unit_of_work(),
        prepare_deletion=account_service.prepare_deletion,
    )
)


@router.get("/users/me/export", response_model=None, dependencies=[Depends(check_export_rate_limit)])
async def export_user_data(
    user: User = Depends(current_active_user),
    db: AsyncSession = Depends(get_db),
    storage: StorageClient = Depends(get_storage),
    export_format: Literal["json", "zip"] = Query(default="json", alias="format"),
) -> JSONResponse | StreamingResponse:
    """Export all of the user's data: JSON by default, or ``?format=zip`` for ``export.json`` plus every photo."""
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    filename = f"myfoodlog-export-{timestamp}"
    if export_format == "zip":
        slot = export_slots.try_acquire()
        if slot is None:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many exports are running; try again shortly",
                headers={"Retry-After": str(EXPORT_RETRY_AFTER_SECONDS)},
            )
        try:
            plan = await account_service.prepare_export_archive(db, user)
        except BaseException:
            slot.release()
            raise
        return StreamingResponse(
            export_archive.stream_archive(plan, storage, slot),
            media_type="application/zip",
            headers={"Content-Disposition": f"attachment; filename={filename}.zip"},
        )
    return JSONResponse(
        content=await account_service.build_export(db, user),
        headers={"Content-Disposition": f"attachment; filename={filename}.json"},
    )
