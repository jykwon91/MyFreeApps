"""Prune ``daily_usage_counters``: one row per bucket per day, dead weight once the day is past."""
from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from contextlib import AbstractAsyncContextManager
from datetime import date, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.daily_usage_constants import DAILY_USAGE_RETENTION_DAYS
from platform_shared.repositories import daily_quota_repo

logger = logging.getLogger(__name__)


async def prune_expired_daily_usage(
    *,
    unit_of_work_factory: Callable[[], AbstractAsyncContextManager[AsyncSession]],
    today: date | None = None,
) -> int:
    """Delete counter rows older than the retention window, in one transaction. Returns how many went."""
    cutoff = (today or daily_quota_repo.utc_today()) - timedelta(days=DAILY_USAGE_RETENTION_DAYS)
    async with unit_of_work_factory() as db:
        return await daily_quota_repo.delete_daily_usage_before(db, day=cutoff)


def build_daily_usage_prune_hook(
    *, unit_of_work_factory: Callable[[], AbstractAsyncContextManager[AsyncSession]],
) -> Callable[[], Awaitable[None]]:
    """The ``prune_daily_usage`` hook for ``create_app_lifespan``."""

    async def prune() -> None:
        deleted = await prune_expired_daily_usage(unit_of_work_factory=unit_of_work_factory)
        if deleted:
            logger.info("Deleted %d expired daily usage counters at startup", deleted)

    return prune
