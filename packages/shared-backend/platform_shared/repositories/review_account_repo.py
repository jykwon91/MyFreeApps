"""Data access for an app's ``ReviewAccount`` model (``ReviewAccountMixin``): the users the review commands may act on."""
import uuid
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.review_user_model import ReviewUserModel
from platform_shared.db.models.review_account import ReviewAccountMixin


async def mark(db: AsyncSession, review_model: type[ReviewAccountMixin], user_id: uuid.UUID) -> None:
    """Record ``user_id`` as a review account (already marked is fine)."""
    await db.execute(insert(review_model).values(user_id=user_id).on_conflict_do_nothing())


async def is_review_account(db: AsyncSession, review_model: type[ReviewAccountMixin], user_id: uuid.UUID) -> bool:
    result = await db.execute(select(review_model.user_id).where(review_model.user_id == user_id))
    return result.scalar_one_or_none() is not None


async def set_active(
    db: AsyncSession,
    review_model: type[ReviewAccountMixin],
    user_id: uuid.UUID,
    *,
    active: bool,
    user_model: ReviewUserModel,
) -> bool:
    """Switch a review account on or off; False when ``user_id`` is not one (or is a superuser)."""
    result = await db.execute(
        update(user_model)
        .where(
            user_model.id == user_id,
            user_model.is_superuser.is_(False),
            user_model.id.in_(select(review_model.user_id)),
        )
        .values(is_active=active)
        .returning(user_model.id)
    )
    return result.scalar_one_or_none() is not None
