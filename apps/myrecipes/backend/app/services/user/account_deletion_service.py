"""What MyRecipes has to do around deleting a user's row."""
import logging
from collections.abc import Callable

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user.user import User
from app.services.recipe import daily_cap_service

logger = logging.getLogger(__name__)


async def prepare_deletion(db: AsyncSession, user: User) -> Callable[[], None] | None:
    """Remove this user's daily Claude-call counters inside the deletion transaction.

    Every domain table cascades from ``users``, but the counters are keyed by the string
    ``myrecipes:user:<id>``, which no foreign key reaches. Nothing to do after the commit, so
    there is no follow-up work to return.
    """
    await daily_cap_service.delete_for_user(db, user.id)
    logger.info("prepare_deletion: daily counters removed, domain rows cascade with the user user_id=%s", user.id)
    return None
