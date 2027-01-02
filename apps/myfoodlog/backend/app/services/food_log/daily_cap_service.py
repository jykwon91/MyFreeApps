"""The per-user daily caps on OpenStreetMap lookups and dish extraction, kept in the database.

One unit is one lookup (``places``) or one Claude call (``extract``). Each count lives in the shared
``daily_usage_counters`` table (bucket ``myfoodlog:user:<id>:<what>``, one row per UTC day), so it holds
across workers and restarts, unlike the in-process rate limits. A review account gets the lower cap
(``platform_shared.services.user_daily_cap_service``). A refused charge changes nothing.
"""
import uuid
from datetime import date

from platform_shared.repositories.daily_quota_repo import delete_daily_usage_for_bucket, release_daily_quota
from platform_shared.services import user_daily_cap_service
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user.review_account import ReviewAccount
from app.core.config import settings
from app.core.usage_bucket import UsageBucket


def bucket_for(user_id: uuid.UUID, bucket: UsageBucket) -> str:
    return f"myfoodlog:user:{user_id}:{bucket.value}"


def _caps(bucket: UsageBucket) -> tuple[int, int]:
    if bucket is UsageBucket.PLACES:
        return settings.daily_places_cap, settings.review_user_daily_places_cap
    return settings.daily_extract_cap, settings.review_user_daily_extract_cap


async def try_charge(db: AsyncSession, user_id: uuid.UUID, bucket: UsageBucket) -> bool:
    """Spend one of today's units of ``bucket``; False when the day's cap is already reached.

    Does not commit: the caller's transaction owns the charge.
    """
    cap, review_cap = _caps(bucket)
    return await user_daily_cap_service.try_charge(
        db, ReviewAccount, user_id, bucket=bucket_for(user_id, bucket), cap=cap, review_cap=review_cap,
    )


async def release(db: AsyncSession, user_id: uuid.UUID, bucket: UsageBucket, day: date) -> None:
    """Give back the unit spent on ``day``: the lookup it paid for never happened."""
    await release_daily_quota(db, bucket=bucket_for(user_id, bucket), amount=1, day=day)


async def delete_for_user(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Remove every day's counters of ``user_id`` (no foreign key reaches them)."""
    for bucket in UsageBucket:
        await delete_daily_usage_for_bucket(db, bucket=bucket_for(user_id, bucket))
