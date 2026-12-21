"""GET /data-retention -- how long practice transcripts are kept, from the same setting the purge reads.

Auth at the ROUTER level (verified users only).
"""
from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.auth import current_active_user
from app.core.config import settings
from app.schemas.tutor.data_retention_schemas import DataRetentionResponse

router = APIRouter(
    prefix="/data-retention",
    tags=["data-retention"],
    dependencies=[Depends(current_active_user)],
)


@router.get("", response_model=DataRetentionResponse)
async def get_data_retention() -> DataRetentionResponse:
    return DataRetentionResponse(transcript_retention_days=settings.ltutor_transcript_retention_days)
