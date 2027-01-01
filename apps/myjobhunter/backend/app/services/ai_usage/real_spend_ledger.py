"""What AI really cost today, counted against the global ceiling beside the estimate.

Every Claude reply's cost (from its token usage, ``claude_cost_usd``) and every Tavily search's
(its credits priced, ``tavily_spend``) is added to ``REAL_SPEND_BUCKET`` right after its
extraction log row. ``ai_quota_service`` refuses a new
reservation once today's real spend plus the call's estimate would pass the caller's share
of the ceiling, so an estimate that runs low can't let real spend run past it by more than the
calls already in flight.
"""
import logging
from datetime import date
from decimal import Decimal

from platform_shared.repositories.daily_quota_repo import get_daily_usage, try_consume_daily_quota_amount, utc_today
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import COUNTER_COLUMN_MAX, MICRO_USD_PER_USD, REAL_SPEND_BUCKET
from app.db.session import unit_of_work

logger = logging.getLogger(__name__)


async def record(cost_usd: Decimal) -> None:
    """Add one reply's or search's real cost to today's real-spend counter. Raises if it can't be written."""
    amount = round(cost_usd * MICRO_USD_PER_USD)
    if amount <= 0:
        return
    async with unit_of_work() as db:
        recorded = await try_consume_daily_quota_amount(
            db, bucket=REAL_SPEND_BUCKET, cap=COUNTER_COLUMN_MAX, amount=amount, day=utc_today(),
        )
    if not recorded:
        # Only past about $2,147 in a day, far beyond any allowed ceiling, which refuses every call.
        logger.error("ai real spend: today's counter is full; cost_micro_usd=%d not recorded", amount)


async def spent_micro_usd(db: AsyncSession, day: date) -> int:
    return await get_daily_usage(db, bucket=REAL_SPEND_BUCKET, today=day)
