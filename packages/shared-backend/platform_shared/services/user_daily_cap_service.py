"""A per-user daily cap on a cost-bearing action, with a lower cap for review accounts.

One unit is one call. The count lives in the shared ``daily_usage_counters`` table (one row per
bucket per UTC day), so it holds across workers and restarts, unlike the in-process rate limits. A
review account (a ``review_account`` row, made only by the review CLI) gets ``review_cap``; everyone
else ``cap``. A refused charge changes nothing.

Each app names its buckets (``<app>:user:<id>`` or ``<app>:user:<id>:<what>``) and deletes them with
``daily_quota_repo.delete_daily_usage_for_bucket`` when the account goes: the key is a plain string, so
no foreign key cascades to it.
"""
import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.db.models.review_account import ReviewAccountMixin
from platform_shared.repositories import review_account_repo
from platform_shared.repositories.daily_quota_repo import try_consume_daily_quota

logger = logging.getLogger(__name__)


async def try_charge(
    db: AsyncSession,
    review_account_model: type[ReviewAccountMixin],
    user_id: uuid.UUID,
    *,
    bucket: str,
    cap: int,
    review_cap: int,
) -> bool:
    """Spend one of today's units of ``bucket`` for ``user_id``; False when the day's cap is reached.

    Does not commit: the caller's transaction owns the charge. Logs only the bucket (app and user id) and the cap.
    """
    is_review = await review_account_repo.is_review_account(db, review_account_model, user_id)
    effective_cap = review_cap if is_review else cap
    charged = await try_consume_daily_quota(db, bucket=bucket, cap=effective_cap)
    if not charged:
        logger.info("daily cap reached: bucket=%s cap=%d", bucket, effective_cap)
    return charged
