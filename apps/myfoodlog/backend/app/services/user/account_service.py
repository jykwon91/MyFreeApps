"""MyFoodLog account-management services.

build_export: assembles a full per-user data export. It carries the user's profile; every table the user
owns is decided in ``app.core.export_coverage`` (a test fails for a table that isn't). Deleting the
account needs no code here: every table that references ``user`` cascades from the user row, which
``tests/test_account_deletion_guards.py`` keeps true.
"""
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user.user import User


async def build_export(db: AsyncSession, user: User) -> dict[str, object]:
    """Assemble the full data export for ``user``: the profile, then a key per table in ``EXPORTED_TABLES``.

    Never includes hashed_password, TOTP secret, or recovery codes.

    ``db`` is unused until the first user-owned table is added: that table's rows are read through it, so the
    signature is the extension point and callers already pass it.
    """
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": {
            "id": str(user.id),
            "email": user.email,
            "display_name": user.display_name,
            "is_verified": user.is_verified,
            "totp_enabled": user.totp_enabled,
        },
    }
