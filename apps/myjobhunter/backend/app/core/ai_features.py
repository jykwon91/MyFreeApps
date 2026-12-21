"""Who may use MyJobHunter's AI features: the one place the rule lives."""
from typing import Protocol

from app.core.config import Settings


class _HasSuperuserFlag(Protocol):
    is_superuser: bool


def ai_features_enabled_for(user: _HasSuperuserFlag, settings: Settings) -> bool:
    """``everyone`` allows any user, ``superusers`` only superusers, ``off`` nobody."""
    if settings.ai_features_mode == "everyone":
        return True
    return settings.ai_features_mode == "superusers" and bool(user.is_superuser)
