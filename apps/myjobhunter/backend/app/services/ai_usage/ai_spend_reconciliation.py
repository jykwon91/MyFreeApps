"""Once a day across the deploy, log what the quota charged against what Claude actually cost.

The global ceiling counts ESTIMATED spend. Comparing yesterday's counter with the
real ``extraction_logs.cost_usd`` total makes drift in the estimate visible. It
only logs: it never blocks or fails a request.
"""
from __future__ import annotations

import logging
from datetime import date, timedelta

from platform_shared.repositories.daily_quota_repo import get_daily_usage, try_consume_daily_quota_amount

from app.core.ai_quota_constants import (
    AI_RECONCILED_CONTEXT_TYPES,
    GLOBAL_BUCKET,
    MICRO_USD_PER_USD,
    RECONCILED_BUCKET,
)
from app.db.session import AsyncSessionLocal, unit_of_work
from app.repositories.system import extraction_log_repository

logger = logging.getLogger(__name__)

# Per process, so a day costs one database check per worker instead of one per request.
_checked_for: date | None = None


async def log_previous_day_once(today: date) -> None:
    """Log yesterday's estimated vs real spend, from whichever process sees ``today`` first.

    The process that takes the day's marker row logs; every other process and restart that
    day finds it taken and stays quiet.
    """
    global _checked_for
    if _checked_for == today:
        return
    _checked_for = today
    yesterday = today - timedelta(days=1)
    try:
        async with unit_of_work() as db:
            first = await try_consume_daily_quota_amount(
                db, bucket=RECONCILED_BUCKET, cap=1, amount=1, day=today,
            )
        if not first:
            return
        async with AsyncSessionLocal() as db:
            estimated = await get_daily_usage(db, bucket=GLOBAL_BUCKET, today=yesterday) / MICRO_USD_PER_USD
            real = await extraction_log_repository.sum_cost_for_day(
                db, context_types=AI_RECONCILED_CONTEXT_TYPES, day=yesterday,
            )
    except Exception:  # noqa: BLE001 - a diagnostic must never fail the user's request
        logger.exception("ai quota reconciliation failed for %s", yesterday)
        return
    level = logging.WARNING if real > estimated else logging.INFO
    logger.log(
        level,
        "ai quota reconciliation day=%s estimated_usd=%.2f real_usd=%.2f",
        yesterday, estimated, real,
    )
