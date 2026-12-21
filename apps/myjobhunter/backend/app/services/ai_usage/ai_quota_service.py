"""Daily quota for interactive AI calls: a per-user cap and a global spend ceiling.

Both counters live in the shared ``daily_usage_counters`` table and are consumed
with ``platform_shared``'s single-statement upsert, so concurrent requests can't
overshoot a cap. A call reserves its units on the user bucket, then its estimated
cost on the global bucket (fixed order, so concurrent calls can't deadlock on row
locks). Both run in one transaction of their own: a refused global reserve rolls
the user reserve back, and an accepted reservation commits before the Claude call
so a failed call can't un-spend it.
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from platform_shared.repositories.daily_quota_repo import (
    try_consume_daily_quota_amount,
    utc_today,
)

from app.core.ai_quota_constants import (
    AI_GLOBAL_QUOTA_CODE,
    AI_USER_QUOTA_CODE,
    GLOBAL_BUCKET,
    MICRO_USD_PER_USD,
    USER_BUCKET_PREFIX,
    AiCallKind,
)
from app.core.config import settings
from app.db.session import unit_of_work
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.ai_usage.retry_after import seconds_until_utc_midnight

logger = logging.getLogger(__name__)


def user_bucket(user_id: uuid.UUID) -> str:
    return f"{USER_BUCKET_PREFIX}{user_id}"


async def reserve(user_id: uuid.UUID, kind: AiCallKind) -> None:
    """Charge one ``kind`` call to today's quotas, or raise :class:`AiQuotaExceeded`."""
    units = kind.value
    day = utc_today()
    retry_after = seconds_until_utc_midnight(datetime.now(timezone.utc))
    global_cap = round(settings.ai_global_daily_spend_usd * MICRO_USD_PER_USD)
    global_amount = units * round(settings.ai_estimated_cost_usd_per_unit * MICRO_USD_PER_USD)

    async with unit_of_work() as db:
        if not await try_consume_daily_quota_amount(
            db,
            bucket=user_bucket(user_id),
            cap=settings.ai_user_daily_units,
            amount=units,
            day=day,
        ):
            logger.info("ai quota: user daily cap reached user_id=%s kind=%s", user_id, kind.name)
            raise AiQuotaExceeded(
                code=AI_USER_QUOTA_CODE,
                message=_user_message(retry_after),
                retry_after_seconds=retry_after,
            )
        if not await try_consume_daily_quota_amount(
            db, bucket=GLOBAL_BUCKET, cap=global_cap, amount=global_amount, day=day,
        ):
            logger.warning("ai quota: GLOBAL daily spend ceiling reached kind=%s", kind.name)
            # Raising inside unit_of_work rolls the user reservation back.
            raise AiQuotaExceeded(
                code=AI_GLOBAL_QUOTA_CODE,
                message=_global_message(retry_after),
                retry_after_seconds=retry_after,
            )


def _user_message(retry_after_seconds: int) -> str:
    return (
        "You've reached today's limit for AI features. "
        f"It resets in {_duration(retry_after_seconds)} (midnight UTC)."
    )


def _global_message(retry_after_seconds: int) -> str:
    return (
        "AI features are at capacity for today. "
        f"Try again in {_duration(retry_after_seconds)} (midnight UTC)."
    )


def _duration(seconds: int) -> str:
    hours, remainder = divmod(seconds, 3600)
    minutes = remainder // 60
    if hours:
        return f"{hours}h {minutes}m"
    return f"{max(minutes, 1)}m"
