"""GET /privacy -- how long practice transcripts are kept, from the same setting the purge reads.

Auth at the ROUTER level (verified users only).
"""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.auth import current_active_user
from app.core.config import settings
from app.schemas.tutor.privacy_schemas import PrivacyResponse

router = APIRouter(
    prefix="/privacy",
    tags=["privacy"],
    dependencies=[Depends(current_active_user)],
)


@router.get("", response_model=PrivacyResponse)
async def get_privacy() -> PrivacyResponse:
    return PrivacyResponse(transcript_retention_days=settings.ltutor_transcript_retention_days)
