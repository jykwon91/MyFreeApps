"""AI-feature access for code that has only a user id: workers and background jobs."""
from __future__ import annotations

import logging
import uuid

from app.core.ai_features import ai_features_enabled_for
from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.repositories.user import user_repo

logger = logging.getLogger(__name__)


async def ai_enabled_for_user_id(user_id: uuid.UUID) -> bool:
    """False for a user who may not use AI, and for one that no longer exists."""
    async with AsyncSessionLocal() as db:
        user = await user_repo.get_by_id(db, user_id)
    if user is None:
        return False
    enabled = ai_features_enabled_for(user, settings)
    if not enabled:
        logger.debug("ai features not enabled for user_id=%s mode=%s", user_id, settings.ai_features_mode)
    return enabled
