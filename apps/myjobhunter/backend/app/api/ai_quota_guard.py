"""Route helper: charge today's AI quota or answer 429 with the reset time."""
import uuid

from fastapi import HTTPException

from app.core.ai_quota_constants import AiCallKind
from app.services.ai_usage import ai_quota_service
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded


async def enforce_ai_quota(user_id: uuid.UUID, kind: AiCallKind) -> None:
    """Call after auth and cheap validation, BEFORE any Claude call."""
    try:
        await ai_quota_service.reserve(user_id, kind)
    except AiQuotaExceeded as exc:
        # {code, reason} is the detail shape the web client already reads.
        raise HTTPException(
            status_code=429,
            detail={
                "code": exc.code,
                "reason": exc.message,
                "retry_after_seconds": exc.retry_after_seconds,
            },
            headers={"Retry-After": str(exc.retry_after_seconds)},
        ) from exc
