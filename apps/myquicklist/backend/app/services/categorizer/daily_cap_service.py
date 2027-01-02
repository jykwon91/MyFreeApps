"""The per-user daily cap on categorizer calls, kept in the database.

One unit is one Claude call. The count lives in the shared ``daily_usage_counters`` table
(bucket ``myquicklist:user:<id>``, one row per UTC day), so it holds across workers and
restarts, unlike the in-process rate limits. A review account (a ``review_account`` row, made
only by the CLI) gets ``REVIEW_USER_DAILY_CAP``; everyone else ``DAILY_CATEGORIZE_CAP``
(``platform_shared.services.user_daily_cap_service``).

A refused charge changes nothing, so an entry the cap keeps failing is never charged for.
"""
import uuid

from platform_shared.repositories.daily_quota_repo import delete_daily_usage_for_bucket
from platform_shared.services import user_daily_cap_service
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user.review_account import ReviewAccount
from app.core.config import settings


def user_bucket(user_id: uuid.UUID) -> str:
    return f"myquicklist:user:{user_id}"


async def try_charge(db: AsyncSession, user_id: uuid.UUID) -> bool:
    """Spend one of today's calls for ``user_id``; False when the day's cap is already reached.

    Does not commit: the caller's transaction owns the charge.
    """
    return await user_daily_cap_service.try_charge(
        db,
        ReviewAccount,
        user_id,
        bucket=user_bucket(user_id),
        cap=settings.daily_categorize_cap,
        review_cap=settings.review_user_daily_cap,
    )


async def delete_for_user(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Remove every day's counter of ``user_id`` (no foreign key reaches it)."""
    await delete_daily_usage_for_bucket(db, bucket=user_bucket(user_id))
