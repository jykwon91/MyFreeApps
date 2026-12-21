"""Resume upload and job-status routes.

POST /resumes                         — multipart upload; returns the created job
GET  /resume-upload-jobs              — list user's recent jobs (last 25)
GET  /resume-upload-jobs/{id}         — single job status
GET  /resume-upload-jobs/{id}/download — JSON with presigned download URL

All routes require authentication. All reads are tenant-scoped on user_id.
Raw MinIO object keys are never returned — use the /download endpoint.
"""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from platform_shared.core.capped_upload import read_upload_or_reject
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.ai_quota_guard import enforce_ai_quota, refund_ai_quota
from app.core.ai_features import ai_features_enabled_for
from app.core.ai_quota_constants import AI_DISABLED_CODE, AiCallKind
from app.core.ai_quota_messages import (
    AI_PARSING_DEFERRED_MESSAGE,
    AI_PARSING_NOT_ENABLED_MESSAGE,
    AI_PARSING_SWITCHED_OFF_MESSAGE,
)
from app.core.auth import current_active_user
from app.core.config import settings
from app.core.rate_limit import RateLimiter, check_user_rate_limit
from app.db.session import get_db
from app.models.user.user import User
from app.schemas.jobs.resume_upload_job_response import ResumeUploadJobResponse
from app.services.ai_usage.ai_quota_charge import AiQuotaCharge
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.jobs.resume_upload_service import (
    create_upload,
    get_status,
    list_recent,
    presigned_download_url,
)
from app.services.jobs.resume_validator import ResumeRejected, too_large_reason
from app.services.profile.profile_service import get_or_create_profile

router = APIRouter()

_NOT_FOUND_JOB = "Resume upload job not found"

# Per-user limit for resume uploads: each accepted upload queues a Claude parse
# of the whole document. A legitimate user uploads once, maybe a couple more
# times after a rejected or mis-parsed file; 10 / 5 min matches the other
# document-sized Claude endpoints and leaves room for retries. In-memory per
# process and the API runs 2 uvicorn workers, so the effective budget is up
# to ~2x.
_UPLOAD_LIMITER = RateLimiter(max_attempts=10, window_seconds=300)


@router.post("/resumes", response_model=ResumeUploadJobResponse, status_code=201)
async def upload_resume(
    file: UploadFile = File(...),
    user: User = Depends(current_active_user),
) -> ResumeUploadJobResponse:
    """Accept a resume file upload, store it in MinIO, and queue a parse job.

    Rate limited per user (10 / 5 min); 429 when exceeded.
    """
    check_user_rate_limit(user.id, _UPLOAD_LIMITER)
    content = await read_upload_or_reject(
        file, settings.max_resume_upload_bytes, status_code=413, detail=too_large_reason(settings.max_resume_upload_bytes),
    )
    profile = await get_or_create_profile(user.id)

    # The parse worker's Claude call is what this upload queues: charge it now, and give
    # it back when no job was queued. The upload itself is only storage, so it is never
    # refused for AI reasons: with AI off for this user, over the daily cap or switched
    # off, the file is stored and its job is recorded as not parsed, with the reason.
    charge: AiQuotaCharge | None = None
    not_parsed_reason: str | None = None
    if not ai_features_enabled_for(user, settings):
        not_parsed_reason = AI_PARSING_NOT_ENABLED_MESSAGE
    else:
        try:
            charge = await enforce_ai_quota(user, AiCallKind.RESUME_UPLOAD)
        except AiQuotaExceeded as exc:
            # Only a spent cap resets at midnight; with AI switched off, uploading again later changes nothing.
            not_parsed_reason = (
                AI_PARSING_SWITCHED_OFF_MESSAGE if exc.code == AI_DISABLED_CODE else AI_PARSING_DEFERRED_MESSAGE
            )
    try:
        job = await create_upload(
            file_bytes=content,
            filename=file.filename or "resume",
            content_type=file.content_type or "",
            user_id=user.id,
            profile_id=profile.id,
            not_parsed_reason=not_parsed_reason,
        )
    except ResumeRejected as exc:
        if charge is not None:
            await refund_ai_quota(charge)
        msg = str(exc)
        if "exceeds" in msg:
            raise HTTPException(status_code=413, detail=msg) from exc
        raise HTTPException(status_code=415, detail=msg) from exc
    # Not refunded on any other failure. This holds for commit failures only: a commit that raised
    # may still have queued the job, and the worker would then call Claude on an uncharged upload.

    return ResumeUploadJobResponse.model_validate(job)


@router.get("/resume-upload-jobs", response_model=list[ResumeUploadJobResponse])
async def list_resume_jobs(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> list[ResumeUploadJobResponse]:
    """Return the user's 25 most recent resume upload jobs."""
    jobs = await list_recent(user.id, db)
    return [ResumeUploadJobResponse.model_validate(j) for j in jobs]


@router.get("/resume-upload-jobs/{job_id}", response_model=ResumeUploadJobResponse)
async def get_resume_job(
    job_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> ResumeUploadJobResponse:
    """Return a single resume upload job. 404 if not found or not owned by caller."""
    job = await get_status(job_id, user.id, db)
    if job is None:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_JOB)
    return ResumeUploadJobResponse.model_validate(job)


@router.get("/resume-upload-jobs/{job_id}/download")
async def get_resume_download_url(
    job_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(current_active_user),
) -> dict[str, str]:
    """Return a short-lived presigned URL for downloading the resume file.

    Returns ``{"url": "<presigned URL>"}`` rather than a 302 redirect so
    the frontend can trigger a browser download without CORS pre-flight issues.
    Valid for 1 hour.
    """
    url = await presigned_download_url(job_id, user.id, db)
    if url is None:
        raise HTTPException(status_code=404, detail=_NOT_FOUND_JOB)
    return {"url": url}
