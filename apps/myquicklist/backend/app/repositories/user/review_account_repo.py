"""Data access for review accounts: the users the review commands may act on."""
import uuid

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user.review_account import ReviewAccount
from app.models.user.user import User


async def mark(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Record ``user_id`` as a review account (already marked is fine)."""
    await db.execute(insert(ReviewAccount).values(user_id=user_id).on_conflict_do_nothing())


async def is_review_account(db: AsyncSession, user_id: uuid.UUID) -> bool:
    result = await db.execute(select(ReviewAccount.user_id).where(ReviewAccount.user_id == user_id))
    return result.scalar_one_or_none() is not None


async def get_by_email(db: AsyncSession, email: str) -> User | None:
    """The review account with this email (any capitals); never a superuser or an unmarked user."""
    result = await db.execute(
        select(User)
        .join(ReviewAccount, ReviewAccount.user_id == User.id)
        .where(func.lower(User.email) == email.lower(), User.is_superuser.is_(False))
    )
    return result.scalar_one_or_none()


async def set_active(db: AsyncSession, user_id: uuid.UUID, *, active: bool) -> bool:
    """Switch a review account on or off; False when ``user_id`` is not one."""
    result = await db.execute(
        update(User)
        .where(
            User.id == user_id,
            User.is_superuser.is_(False),
            User.id.in_(select(ReviewAccount.user_id)),
        )
        .values(is_active=active)
        .returning(User.id)
    )
    return result.scalar_one_or_none() is not None
