"""Route helpers: charge today's AI quota, hand it back, and answer 429 with the reset time."""
import logging

from fastapi import Request
from fastapi.responses import JSONResponse

from app.core.ai_features import ai_features_enabled_for
from app.core.ai_quota_constants import AI_NOT_ENABLED_CODE, AiCallKind
from app.core.ai_quota_messages import AI_NOT_ENABLED_MESSAGE
from app.core.config import settings
from app.models.user.user import User
from app.services.ai_usage import ai_quota_service
from app.services.ai_usage.ai_features_not_enabled import AiFeaturesNotEnabled
from app.services.ai_usage.ai_quota_charge import AiQuotaCharge
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded

logger = logging.getLogger(__name__)


def require_ai_features(user: User) -> None:
    """Raises AiFeaturesNotEnabled (a 403) for a user who may not use AI. Writes nothing."""
    if not ai_features_enabled_for(user, settings):
        raise AiFeaturesNotEnabled


async def enforce_ai_quota(user: User, kind: AiCallKind) -> AiQuotaCharge:
    """Call after auth and validation, BEFORE any Claude call.

    Raises AiFeaturesNotEnabled (403) before any quota write, then AiQuotaExceeded (429).
    """
    require_ai_features(user)
    return await ai_quota_service.reserve(user.id, kind)


async def gate_url_fallback(user: User) -> AiQuotaCharge:
    """Charge the Claude fallback of a job-posting URL read, right before it runs, and return the charge.

    Passed as ``before_claude`` so a page the schema.org read handles stays free. Access
    (``require_ai_features``) is checked by the route before the page is fetched. Nothing
    refunds it: Claude is called right after.
    """
    return await enforce_ai_quota(user, AiCallKind.EXTRACT_FROM_URL)


async def refund_ai_quota(charge: AiQuotaCharge) -> None:
    """Hand a charge back when the request is refused before Claude was called.

    A failed refund is logged and swallowed: it must not replace the error the caller is raising.
    """
    try:
        await ai_quota_service.refund(charge)
    except Exception:  # noqa: BLE001 - the original error matters more; the refund is best-effort
        logger.exception("Could not refund an AI quota charge: user_id=%s kind=%s", charge.user_id, charge.kind.value)


async def ai_quota_exceeded_handler(_request: Request, exc: AiQuotaExceeded) -> JSONResponse:
    """The 429 for a spent cap; ``{code, reason}`` is the detail shape the web client reads."""
    detail: dict[str, object] = {"code": exc.code, "reason": exc.message}
    headers: dict[str, str] = {}
    if exc.retry_after_seconds is not None:
        detail["retry_after_seconds"] = exc.retry_after_seconds
        headers["Retry-After"] = str(exc.retry_after_seconds)
    return JSONResponse(status_code=429, content={"detail": detail}, headers=headers)


async def ai_features_not_enabled_handler(_request: Request, _exc: AiFeaturesNotEnabled) -> JSONResponse:
    """The 403 for a user outside private testing; ``{code, reason}`` is the shape the web client reads."""
    return JSONResponse(
        status_code=403,
        content={"detail": {"code": AI_NOT_ENABLED_CODE, "reason": AI_NOT_ENABLED_MESSAGE}},
    )
