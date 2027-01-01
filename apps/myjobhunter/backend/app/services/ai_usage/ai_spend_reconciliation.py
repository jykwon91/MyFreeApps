"""Once a day across the deploy, log what the quota charged against what Claude actually cost.

The global ceiling counts both the estimate reserved per call (``GLOBAL_BUCKET``) and real
spend (``REAL_SPEND_BUCKET``, the ledger the ceiling enforces). Yesterday's estimate is
compared with the real ``extraction_logs.cost_usd`` total of EVERY context type, broken down
by type, so drift in the estimate is visible; spend on a type no charge or allowance covers
(outside ``AI_RECONCILED_CONTEXT_TYPES``) is named. The ledger is compared with the logs total
too: a gap past ``AI_RECONCILIATION_LEDGER_TOLERANCE_USD`` means one side lost a write, so the
ceiling enforced the wrong amount. Any of these logs at WARNING. It only logs: it never blocks
or fails a request.
"""
from __future__ import annotations

import logging
from datetime import date, timedelta

from platform_shared.repositories.daily_quota_repo import get_daily_usage, try_consume_daily_quota_amount

from app.core.ai_quota_constants import (
    AI_RECONCILED_CONTEXT_TYPES,
    AI_RECONCILIATION_LEDGER_TOLERANCE_USD,
    GLOBAL_BUCKET,
    MICRO_USD_PER_USD,
    RECONCILED_BUCKET,
)
from app.db.session import AsyncSessionLocal, unit_of_work
from app.repositories.system import extraction_log_repository
from app.services.ai_usage import real_spend_ledger
from app.services.ai_usage.cost_breakdown import format_cost_breakdown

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
            by_type = await extraction_log_repository.cost_by_context_type_for_day(db, day=yesterday)
            ledger = await real_spend_ledger.spent_micro_usd(db, yesterday) / MICRO_USD_PER_USD
    except Exception:  # noqa: BLE001 - a diagnostic must never fail the user's request
        logger.exception("ai quota reconciliation failed for %s", yesterday)
        return
    real = sum(by_type.values())
    unreconciled = {t: usd for t, usd in by_type.items() if t not in AI_RECONCILED_CONTEXT_TYPES and usd > 0}
    ledger_gap = abs(ledger - real) > AI_RECONCILIATION_LEDGER_TOLERANCE_USD
    level = logging.WARNING if real > estimated or unreconciled or ledger_gap else logging.INFO
    logger.log(
        level,
        "ai quota reconciliation day=%s estimated_usd=%.2f real_usd=%.2f ledger_usd=%.2f by_type=%s unreconciled=%s",
        yesterday, estimated, real, ledger, format_cost_breakdown(by_type), format_cost_breakdown(unreconciled),
    )
