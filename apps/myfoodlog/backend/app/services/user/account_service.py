"""MyFoodLog account-management services.

prepare_deletion: passed to the shared account-deletion routes (``DELETE /users/me``, the admin delete, the
review CLI). Places, visits, dishes, photo rows, merges, sessions and error reports reference ``user.id`` (or
a row that does) with ON DELETE CASCADE, so deleting the user row removes them. Two things no foreign key
reaches are handled here: the daily usage counters (keyed by a string holding the user id) are deleted, and
every stored photo key is collected so the files are removed once the deletion commits.

build_export / prepare_export_archive: a per-user data export. ``build_export`` is the JSON (profile, places,
visits, dishes, place merges, photo list); ``prepare_export_archive`` reads the same for the zip, which
``export_archive.stream_archive`` then streams with every finished photo in both sizes (the JSON names them under
``file`` and ``thumb_file``). The ``deleted_record`` table is not exported: it holds ids only.
"""
import json
import logging
from collections.abc import Callable
from datetime import datetime, timezone
from functools import partial

from platform_shared.services.stored_file_removal import remove_stored_files
from platform_shared.db.session import release_connection
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.export_archive_plan import ExportArchivePlan
from app.core.export_photo import ExportPhoto
from app.core.media_status import MediaStatus
from app.core.storage import get_storage
from app.mappers import dish_mapper, media_mapper, place_mapper, visit_mapper
from app.models.food_log.visit_media import VisitMedia
from app.models.user.user import User
from app.repositories.food_log import (
    dish_repository,
    media_repository,
    place_merge_repository,
    place_repository,
    visit_repository,
)
from app.services.food_log import daily_cap_service
from app.services.user.export_archive import photo_path

logger = logging.getLogger(__name__)



async def prepare_deletion(db: AsyncSession, user: User) -> Callable[[], None]:
    """Collect this user's stored photo keys and delete the counters; returns what to run after the commit.

    Removing stored files can't be undone by a rollback, so it can't happen before the commit.
    """
    storage_keys = await media_repository.keys_for_user(db, user.id)
    await daily_cap_service.delete_for_user(db, user.id)
    logger.info("prepare_deletion: counters removed, photo files=%d, domain rows cascade user_id=%s", len(storage_keys), user.id)
    return partial(remove_stored_files, get_storage, storage_keys)


async def _finished_photos(db: AsyncSession, user: User) -> list[VisitMedia]:
    rows = await media_repository.list_for_user(db, user.id)
    return [row for row in rows if row.status == MediaStatus.READY.value]


async def _export_payload(db: AsyncSession, user: User, photos: list[VisitMedia], *, with_files: bool) -> dict[str, object]:
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": {
            "id": str(user.id),
            "email": user.email,
            "display_name": user.display_name,
            "is_verified": user.is_verified,
            "totp_enabled": user.totp_enabled,
        },
        "places": [place_mapper.to_response(row).model_dump(mode="json") for row in await place_repository.list_for_user(db, user.id)],
        "visits": [visit_mapper.to_response(row).model_dump(mode="json") for row in await visit_repository.list_for_user(db, user.id)],
        "dishes": [dish_mapper.to_response(row).model_dump(mode="json") for row in await dish_repository.list_for_user(db, user.id)],
        "place_merges": [
            place_mapper.merge_to_response(row).model_dump(mode="json")
            for row in await place_merge_repository.list_for_user(db, user.id)
        ],
        "visit_media": [
            media_mapper.to_export_row(
                row,
                file=photo_path(row.id, "photo", row.content_type) if with_files else None,
                thumb_file=photo_path(row.id, "thumb", row.content_type) if with_files else None,
            ).model_dump(mode="json")
            for row in photos
        ],
    }


async def build_export(db: AsyncSession, user: User) -> dict[str, object]:
    """Assemble the export's JSON for ``user``: the profile, then a key per table in ``EXPORTED_TABLES``.

    Never includes hashed_password, TOTP secret, or recovery codes. Only finished photos are listed (a
    pending row has no file), with their file names null: the zip is what holds the files.
    """
    return await _export_payload(db, user, await _finished_photos(db, user), with_files=False)


async def prepare_export_archive(db: AsyncSession, user: User) -> ExportArchivePlan:
    """Read everything the zip holds that comes from the database, then hand the connection back.

    The photos themselves are fetched later, while the zip streams (``export_archive.stream_archive``).
    """
    photos = await _finished_photos(db, user)
    payload = await _export_payload(db, user, photos, with_files=True)
    plan = ExportArchivePlan(
        export_json=json.dumps(payload, indent=2),
        photos=[ExportPhoto(row.id, row.content_type, row.storage_key, row.thumb_key) for row in photos],
    )
    await release_connection(db)
    return plan
