"""Who may use MyJobHunter's AI features: the one place the rule lives."""
from typing import Protocol

from app.core.config import Settings


class _HasSuperuserFlag(Protocol):
    is_superuser: bool


def ai_spend_allowed(settings: Settings) -> bool:
    """False when AI is switched off for everyone: ``AI_FEATURES_MODE=off`` or a global ceiling of 0.

    The one switch every Claude path reads: ``AiQuotaService.reserve`` for requests, and
    ``ai_access_service.background_allowance`` for workers, retries and scheduled jobs; and
    ``ai_budget_check.check_budget`` again before every Claude call. Both settings are read
    once at startup, so a change needs the api and worker containers recreated.
    """
    return settings.ai_features_mode != "off" and settings.ai_global_daily_spend_usd > 0


def ai_features_enabled_for(user: _HasSuperuserFlag, settings: Settings) -> bool:
    """``everyone`` allows any user, ``superusers`` only superusers, ``off`` nobody."""
    if settings.ai_features_mode == "everyone":
        return True
    return settings.ai_features_mode == "superusers" and bool(user.is_superuser)
