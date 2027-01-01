"""MyQuickList account-management services.

prepare_deletion: passed to the shared account-deletion routes (``DELETE /users/me``, the admin delete, the review CLI). Lists, entries,
corrections, sessions and error reports reference ``user.id`` with ON DELETE CASCADE, so
deleting the user row removes them. The daily categorizer counters are keyed by a string
holding the user id, so no foreign key reaches them and they are deleted here.

build_export: assembles a full per-user data export: profile, lists, entries and
the corrections the categorizer learns from.
"""
import logging
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.mappers import category_correction_mapper, entry_mapper, quick_list_mapper
from app.models.user.user import User
from app.repositories.quick_list import (
    category_correction_repository,
    entry_repository,
    quick_list_repository,
)
from app.services.categorizer import daily_cap_service

logger = logging.getLogger(__name__)


async def prepare_deletion(db: AsyncSession, user: User) -> None:
    """Delete the app-owned data no foreign key reaches; every domain table cascades from the user row.

    Nothing to do after the commit, so it returns None.
    """
    await daily_cap_service.delete_for_user(db, user.id)
    logger.info("prepare_deletion: daily counters removed, domain rows cascade with the user user_id=%s", user.id)


async def build_export(db: AsyncSession, user: User) -> dict[str, object]:
    """Assemble the full data export for ``user``.

    Never includes hashed_password, TOTP secret, or recovery codes.
    """
    lists = await quick_list_repository.list_with_open_counts(db, user.id)
    entries = await entry_repository.list_for_user(db, user.id)
    corrections = await category_correction_repository.list_with_entries_for_user(db, user.id)
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": {
            "id": str(user.id),
            "email": user.email,
            "display_name": user.display_name,
            "is_verified": user.is_verified,
            "totp_enabled": user.totp_enabled,
        },
        "lists": [quick_list_mapper.to_response(row, count).model_dump(mode="json") for row, count in lists],
        "entries": [entry_mapper.to_response(row).model_dump(mode="json") for row in entries],
        "category_corrections": [
            category_correction_mapper.to_export(correction, entry).model_dump(mode="json")
            for correction, entry in corrections
        ],
    }
