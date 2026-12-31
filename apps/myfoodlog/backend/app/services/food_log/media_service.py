"""Photos of a visit: upload through the API, list with signed URLs, delete.

Upload order, so a crash never loses track of an object: the server cleans the image (decode, strip EXIF and
GPS, re-encode) and cuts two sizes; the row is saved ``pending`` and committed; both files are written; the row
turns ``ready``. A row left ``pending`` and any object without a row are removed by the nightly sweep
(``media_sweep_service``). The same ``client_id`` again returns the first photo and writes nothing twice.
"""
import logging
import uuid
from datetime import datetime

from platform_shared.core.image_cleaning import filename_for_content_type
from platform_shared.core.storage import StorageClient, storage_error_code
from platform_shared.schemas.storage.new_stored_object import NewStoredObject
from platform_shared.services.storage.object_upload import upload_objects
from platform_shared.services.storage.stored_object_cleanup import delete_stored_files
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deleted_entity import DeletedEntity
from app.core.dish_not_found_error import DishNotFoundError
from app.core.food_log_constants import MEDIA_STORAGE_PREFIX
from app.core.media_not_found_error import MediaNotFoundError
from app.core.media_storage_unavailable_error import MediaStorageUnavailableError
from app.core.media_status import MediaStatus
from app.core.visit_not_found_error import VisitNotFoundError
from app.db.session import unit_of_work
from app.mappers import media_mapper
from app.repositories.food_log import deleted_record_repository, dish_repository, media_repository, visit_repository
from app.schemas.food_log.media_response import MediaResponse
from app.services.food_log import deleted_record_service, photo_processing

logger = logging.getLogger(__name__)


async def _check_targets(db: AsyncSession, user_id: uuid.UUID, visit_id: uuid.UUID, dish_id: uuid.UUID | None) -> None:
    """The visit is the user's, and a dish (when named) is the user's and belongs to that visit."""
    if await visit_repository.get_for_user(db, user_id, visit_id) is None:
        raise VisitNotFoundError
    if dish_id is not None:
        dish = await dish_repository.get_for_user(db, user_id, dish_id)
        if dish is None or dish.visit_id != visit_id:
            raise DishNotFoundError


async def upload(
    user_id: uuid.UUID,
    visit_id: uuid.UUID,
    *,
    content: bytes,
    declared_content_type: str | None,
    client_id: uuid.UUID,
    dish_id: uuid.UUID | None,
    taken_at: datetime | None,
    storage: StorageClient,
) -> tuple[MediaResponse, bool]:
    """Clean, store and record one photo; returns it and whether it is new.

    A photo already finished under this ``client_id`` is returned as it is, before the bytes are looked at. A
    retry of a photo whose first try never finished writing completes it and counts as new. Raises
    ``VisitNotFoundError`` and ``DishNotFoundError`` for ids that aren't the user's (a dish must belong to the
    same visit), ``ImageRejected`` for a file that isn't a photo we accept, and
    ``RecordDeletedError`` for a ``client_id`` of a photo the owner deleted, and ``MediaStorageUnavailableError`` when the files can't be written (the row stays pending for the retry or
    the sweep).
    """
    async with unit_of_work() as db:
        await _check_targets(db, user_id, visit_id, dish_id)
        existing = await media_repository.find_by_client_id(db, user_id, client_id)
        if existing is not None and existing.status == MediaStatus.READY.value:
            return media_mapper.to_response(existing, storage), False
        await deleted_record_service.refuse_if_deleted(db, user_id, DeletedEntity.MEDIA, client_id)

    variants = await photo_processing.clean_and_resize(content, declared_content_type)
    prefix = f"{MEDIA_STORAGE_PREFIX}/{user_id}"
    new_values = {
        "id": uuid.uuid4(),
        "user_id": user_id,
        "visit_id": visit_id,
        "dish_id": dish_id,
        "client_id": client_id,
        "storage_key": StorageClient.generate_key(prefix, filename_for_content_type("photo", variants.content_type)),
        "thumb_key": StorageClient.generate_key(prefix, filename_for_content_type("thumb", variants.content_type)),
        "content_type": variants.content_type,
        "size_bytes": 0,
        "taken_at": taken_at,
        "status": MediaStatus.PENDING.value,
    }
    async with unit_of_work() as db:
        media, inserted = await media_repository.insert_idempotent(db, new_values)
        if inserted:
            await deleted_record_service.refuse_if_deleted(db, user_id, DeletedEntity.MEDIA, client_id)
        if media.status == MediaStatus.READY.value:
            return media_mapper.to_response(media, storage), False
        # A pending row from an earlier try keeps its own keys: write there, so no object is left unnamed.
        media_id, full_key, thumb_key = media.id, media.storage_key, media.thumb_key

    try:
        await upload_objects(
            storage,
            [
                NewStoredObject(key=full_key, content=variants.full, content_type=variants.content_type),
                NewStoredObject(key=thumb_key, content=variants.thumb, content_type=variants.content_type),
            ],
        )
    except Exception as exc:
        logger.error("photo upload failed: media_id=%s code=%s", media_id, storage_error_code(exc))
        raise MediaStorageUnavailableError from exc
    async with unit_of_work() as db:
        await media_repository.mark_ready(db, user_id, media_id, size_bytes=len(variants.full))
        ready = await media_repository.get_fresh_for_user(db, user_id, media_id)
        if ready is None:
            # The photo or its visit was deleted while the files were being written.
            await delete_stored_files(storage, [full_key, thumb_key])
            raise MediaNotFoundError
        return media_mapper.to_response(ready, storage), True


async def list_for_visit(user_id: uuid.UUID, visit_id: uuid.UUID, storage: StorageClient) -> list[MediaResponse]:
    async with unit_of_work() as db:
        if await visit_repository.get_for_user(db, user_id, visit_id) is None:
            raise VisitNotFoundError
        rows = await media_repository.list_for_visit(db, user_id, visit_id)
        return [media_mapper.to_response(row, storage) for row in rows]


async def delete(user_id: uuid.UUID, media_id: uuid.UUID, storage: StorageClient) -> None:
    async with unit_of_work() as db:
        media = await media_repository.get_for_user(db, user_id, media_id)
        if media is None:
            raise MediaNotFoundError
        keys = [media.storage_key, media.thumb_key]
        await deleted_record_repository.add(db, user_id, DeletedEntity.MEDIA, [media.client_id])
        await media_repository.delete_for_user(db, user_id, media_id)
    await delete_stored_files(storage, keys)
