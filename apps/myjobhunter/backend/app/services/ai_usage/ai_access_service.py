"""AI-feature access for code that has only a user id: workers and background jobs."""
from __future__ import annotations

import logging
import uuid

from app.core.ai_features import ai_features_enabled_for, ai_spend_allowed
from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.repositories.user import user_repo

logger = logging.getLogger(__name__)


async def ai_enabled_for_user_id(user_id: uuid.UUID) -> bool:
    """False when AI is switched off, or for a user who may not use it or can no longer sign in.

    The check every worker, retry and scheduled job makes right before a Claude call. A deleted,
    deactivated or unverified account never spends, whatever its mode or superuser flag.
    """
    if not ai_spend_allowed(settings):
        logger.debug("ai is switched off: no background Claude call for user_id=%s", user_id)
        return False
    async with AsyncSessionLocal() as db:
        user = await user_repo.get_by_id(db, user_id)
    if user is None or not user.is_active or not user.is_verified:
        return False
    enabled = ai_features_enabled_for(user, settings)
    if not enabled:
        logger.debug("ai features not enabled for user_id=%s mode=%s", user_id, settings.ai_features_mode)
    return enabled
