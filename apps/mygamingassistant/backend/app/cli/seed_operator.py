"""``python -m app.cli seed-operator``: recreate the operator account after it was deleted in the app."""
from __future__ import annotations

from functools import partial

from platform_shared.cli.seed_operator_command import run_seed_operator

from app.core.config import settings
from app.services.user import seed_user_service


async def run_seed_operator_command() -> int:
    """Create the operator from SEED_USER_EMAIL + SEED_USER_PASSWORD_HASH, empty. Exit code.

    The boot seed never does that again once the deployment has been seeded; this refuses when that
    email already has an account or either setting is empty.
    """
    return await run_seed_operator(
        settings.seed_user_email,
        settings.seed_user_password_hash,
        partial(seed_user_service.seed_operator_user, force=True),
    )
