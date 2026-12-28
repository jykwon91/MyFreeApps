"""AI-feature access for code that has only a user id: workers and background jobs."""
from __future__ import annotations

import logging
import uuid

from app.core.ai_features import ai_features_enabled_for, ai_spend_allowed
from app.core.ai_quota_constants import BackgroundAiJob
from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.repositories.user import user_repo
from app.services.ai_usage.background_allowance import BackgroundAllowance

logger = logging.getLogger(__name__)


async def background_allowance(user_id: uuid.UUID, job: BackgroundAiJob) -> BackgroundAllowance | None:
    """The allowance ``job``'s Claude calls need, or None when this user may not use AI now.

    The check every worker, retry and scheduled job makes right before its Claude calls. None when
    AI is switched off, or for a deleted, deactivated or unverified account, whatever its mode or
    superuser flag; otherwise ``ai_features_mode`` decides.
    """
    if not ai_spend_allowed(settings):
        logger.debug("ai is switched off: no background Claude call for user_id=%s", user_id)
        return None
    async with AsyncSessionLocal() as db:
        user = await user_repo.get_by_id(db, user_id)
    if user is None or not user.is_active or not user.is_verified:
        return None
    if not ai_features_enabled_for(user, settings):
        logger.debug("ai features not enabled for user_id=%s mode=%s", user_id, settings.ai_features_mode)
        return None
    return BackgroundAllowance(user_id=user_id, job=job)
