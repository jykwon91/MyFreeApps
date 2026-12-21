"""Daily quota for interactive AI calls: a per-user cap and a global spend ceiling.

Both counters live in the shared ``daily_usage_counters`` table and are consumed
with ``platform_shared``'s single-statement upsert, so concurrent requests can't
overshoot a cap. A call reserves its units on the user bucket, then its estimated
cost on the global bucket (fixed order, so concurrent calls can't deadlock on row
locks). Both run in one transaction of their own: a refused global reserve rolls
the user reserve back, and an accepted reservation commits before the Claude call
so a failed call can't un-spend it. A call refused before Claude ran is handed
back with ``refund``.

daily_usage_counters rows are never pruned: one row per bucket per day.
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from platform_shared.repositories.daily_quota_repo import (
    release_daily_quota,
    try_consume_daily_quota_amount,
    utc_today,
)

from app.core.ai_quota_constants import (
    AI_CALL_WEIGHTS,
    AI_DISABLED_CODE,
    AI_GLOBAL_QUOTA_CODE,
    AI_USER_QUOTA_CODE,
    GLOBAL_BUCKET,
    MICRO_USD_PER_USD,
    USER_BUCKET_PREFIX,
    AiCallKind,
)
from app.core.ai_quota_messages import (
    AI_DISABLED_MESSAGE,
    ai_capacity_message,
    ai_user_limit_message,
)
from app.core.config import settings
from app.db.session import unit_of_work
from app.services.ai_usage import ai_spend_reconciliation
from app.services.ai_usage.ai_quota_charge import AiQuotaCharge
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.ai_usage.retry_after import format_duration, seconds_until_utc_midnight

logger = logging.getLogger(__name__)

_disabled_logged = False


def user_bucket(user_id: uuid.UUID) -> str:
    return f"{USER_BUCKET_PREFIX}{user_id}"


async def reserve(user_id: uuid.UUID, kind: AiCallKind) -> AiQuotaCharge:
    """Charge one ``kind`` call to today's quotas, or raise :class:`AiQuotaExceeded`."""
    global _disabled_logged
    global_cap = round(settings.ai_global_daily_spend_usd * MICRO_USD_PER_USD)
    if global_cap <= 0:
        if not _disabled_logged:
            _disabled_logged = True
            logger.warning("ai quota: AI_GLOBAL_DAILY_SPEND_USD is 0, interactive AI is switched off")
        raise AiQuotaExceeded(code=AI_DISABLED_CODE, message=AI_DISABLED_MESSAGE, retry_after_seconds=None)

    units = AI_CALL_WEIGHTS[kind]
    day = utc_today()
    retry_after = seconds_until_utc_midnight(datetime.now(timezone.utc))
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
                message=ai_user_limit_message(format_duration(retry_after)),
                retry_after_seconds=retry_after,
            )
        if not await try_consume_daily_quota_amount(
            db, bucket=GLOBAL_BUCKET, cap=global_cap, amount=global_amount, day=day,
        ):
            logger.warning("ai quota: GLOBAL daily spend ceiling reached kind=%s", kind.name)
            # Raising inside unit_of_work rolls the user reservation back.
            raise AiQuotaExceeded(
                code=AI_GLOBAL_QUOTA_CODE,
                message=ai_capacity_message(format_duration(retry_after)),
                retry_after_seconds=retry_after,
            )
    await ai_spend_reconciliation.log_previous_day_once(day)
    return AiQuotaCharge(
        user_id=user_id, kind=kind, day=day, user_units=units, global_amount=global_amount,
    )


async def refund(charge: AiQuotaCharge) -> None:
    """Give back a charge for a call refused before Claude ran, against the day it was charged."""
    async with unit_of_work() as db:
        await release_daily_quota(
            db, bucket=user_bucket(charge.user_id), amount=charge.user_units, day=charge.day,
        )
        await release_daily_quota(
            db, bucket=GLOBAL_BUCKET, amount=charge.global_amount, day=charge.day,
        )
