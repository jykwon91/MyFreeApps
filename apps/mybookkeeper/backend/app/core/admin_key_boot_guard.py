"""Fail loud at boot when ``ADMIN_API_KEY`` is set but shorter than the minimum.

The /admin/db key gate rate-limits wrong keys per client network, but a limiter
only slows guessing: the key's entropy is the real backstop. Unset is a valid
state (the gate then answers 503 and the admin DB API is off), so only a set
key is checked. The value is never echoed, only its length.
"""
from __future__ import annotations

from app.core.admin_key_weak_error import AdminApiKeyTooShortError
from app.core.config import ADMIN_API_KEY_MIN_LENGTH


def check_admin_api_key_strength(*, admin_api_key: str) -> None:
    if not admin_api_key:
        return
    if len(admin_api_key) < ADMIN_API_KEY_MIN_LENGTH:
        raise AdminApiKeyTooShortError(
            f"ADMIN_API_KEY is {len(admin_api_key)} characters; it must be at least "
            f"{ADMIN_API_KEY_MIN_LENGTH}. Set a longer random value in "
            "apps/mybookkeeper/backend/.env.docker, or leave it empty to disable "
            "the admin DB API.",
        )
