"""The per-user daily cap on Claude calls (photo import, discovery search, reading a result), kept in the database.

One unit is one call. The count lives in the shared ``daily_usage_counters`` table (bucket
``myrecipes:user:<id>``, one row per UTC day), so it holds across workers and restarts, unlike the
in-process hourly throttles. A review account (a ``review_account`` row, made only by the CLI) gets
``REVIEW_USER_DAILY_CAP``; everyone else ``DAILY_AI_CAP``
(``platform_shared.services.user_daily_cap_service``). A refused charge changes nothing.
"""
import uuid

from platform_shared.repositories.daily_quota_repo import delete_daily_usage_for_bucket
from platform_shared.services import user_daily_cap_service
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user.review_account import ReviewAccount
from app.core.config import settings
from app.core.daily_cap_reached_error import DailyCapReachedError
from app.db.session import unit_of_work


def user_bucket(user_id: uuid.UUID) -> str:
    return f"myrecipes:user:{user_id}"


async def try_charge(db: AsyncSession, user_id: uuid.UUID) -> bool:
    """Spend one of today's calls for ``user_id``; False when the day's cap is already reached.

    Does not commit: the caller's transaction owns the charge.
    """
    return await user_daily_cap_service.try_charge(
        db,
        ReviewAccount,
        user_id,
        bucket=user_bucket(user_id),
        cap=settings.daily_ai_cap,
        review_cap=settings.review_user_daily_cap,
    )


async def charge_or_raise(user_id: uuid.UUID) -> None:
    """Spend one call, committed on its own so concurrent requests count; raises ``DailyCapReachedError`` when spent."""
    async with unit_of_work() as db:
        if not await try_charge(db, user_id):
            raise DailyCapReachedError


async def delete_for_user(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Remove every day's counter of ``user_id`` (no foreign key reaches it)."""
    await delete_daily_usage_for_bucket(db, bucket=user_bucket(user_id))
