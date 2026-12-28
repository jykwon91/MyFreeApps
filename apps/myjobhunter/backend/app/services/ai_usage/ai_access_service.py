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


async def ai_allowed_for_user_id(user_id: uuid.UUID) -> bool:
    """Whether this user may use AI now. Grants nothing: a Claude call still needs a budget.

    False when AI is switched off, or for a deleted, deactivated or unverified account, whatever
    its mode or superuser flag; otherwise ``ai_features_mode`` decides.
    """
    if not ai_spend_allowed(settings):
        logger.debug("ai is switched off: no background Claude call for user_id=%s", user_id)
        return False
    async with AsyncSessionLocal() as db:
        user = await user_repo.get_by_id(db, user_id)
    if user is None or not user.is_active or not user.is_verified:
        return False
    if not ai_features_enabled_for(user, settings):
        logger.debug("ai features not enabled for user_id=%s mode=%s", user_id, settings.ai_features_mode)
        return False
    return True


async def background_allowance(user_id: uuid.UUID, job: BackgroundAiJob) -> BackgroundAllowance | None:
    """The allowance ``job``'s Claude calls need, or None when this user may not use AI now.

    The check every worker and retry makes right before its Claude calls. Discovery scoring is
    paid per posting, so its allowance comes only from ``ai_quota_service.reserve_discovery_posting``:
    asking here for one is a bug, and raises.
    """
    if job is BackgroundAiJob.DISCOVERY_SCORE:
        raise ValueError("a discovery scoring allowance is made only by reserve_discovery_posting")
    if not await ai_allowed_for_user_id(user_id):
        return None
    return BackgroundAllowance(user_id=user_id, job=job)
