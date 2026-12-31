"""Data access for review accounts: the users the review commands may act on."""
import uuid

from platform_shared.repositories.review_account_repo import (
    is_review_account,
    mark,
)
from platform_shared.repositories.review_account_repo import set_active as _shared_set_active
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user.user import User

__all__ = ["is_review_account", "mark", "set_active"]


async def set_active(db: AsyncSession, user_id: uuid.UUID, *, active: bool) -> bool:
    """Switch a review account on or off; False when ``user_id`` is not one."""
    return await _shared_set_active(db, user_id, active=active, user_model=User)
