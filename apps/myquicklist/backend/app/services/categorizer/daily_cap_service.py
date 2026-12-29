"""The per-user daily cap on categorizer calls, kept in the database.

One unit is one Claude call. The count lives in the shared ``daily_usage_counters`` table
(bucket ``myquicklist:user:<id>``, one row per UTC day), so it holds across workers and
restarts, unlike the in-process rate limits. The operator (the superuser) gets
``DAILY_CATEGORIZE_CAP``; every other account is a review account (the CLI is the only way
one is made) and gets ``REVIEW_USER_DAILY_CAP``. A cap of 0 refuses every call.

A refused charge changes nothing, so an entry the cap keeps failing is never charged for.
"""
import logging
import uuid

from platform_shared.repositories.daily_quota_repo import (
    delete_daily_usage_for_bucket,
    try_consume_daily_quota,
)
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.repositories.user import user_repo

logger = logging.getLogger(__name__)


def user_bucket(user_id: uuid.UUID) -> str:
    return f"myquicklist:user:{user_id}"


async def try_charge(db: AsyncSession, user_id: uuid.UUID) -> bool:
    """Spend one of today's calls for ``user_id``; False when the day's cap is already reached.

    Does not commit: the caller's transaction owns the charge.
    """
    user = await user_repo.get_by_id(db, user_id)
    if user is None:
        return False
    cap = settings.daily_categorize_cap if user.is_superuser else settings.review_user_daily_cap
    charged = await try_consume_daily_quota(db, bucket=user_bucket(user_id), cap=cap)
    if not charged:
        logger.info("categorizer: daily cap reached user_id=%s cap=%d", user_id, cap)
    return charged


async def delete_for_user(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Remove every day's counter of ``user_id`` (no foreign key reaches it)."""
    await delete_daily_usage_for_bucket(db, bucket=user_bucket(user_id))
