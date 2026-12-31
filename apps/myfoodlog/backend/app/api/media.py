"""Photos of a visit. Every route needs the signed-in user (router-level dependency).

    POST   /visits/{id}/media      multipart upload: file, client_id, dish_id?, taken_at? (201 new, 200 replay)
    GET    /visits/{id}/media      the visit's photos with signed URLs for both sizes (valid for 15 minutes)
    DELETE /media/{id}

The server re-encodes every upload (no EXIF, no GPS) and stores a ~1600 px and a ~400 px size. Another user's
visit, dish or photo is a 404, never a 403.
"""
import datetime as dt
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from platform_shared.core.capped_upload import read_upload_or_reject
from platform_shared.core.image_cleaning import image_too_large_reason
from platform_shared.core.image_pixel_limit_error import ImagePixelLimitError
from platform_shared.core.image_rejected import ImageRejected
from platform_shared.core.storage import StorageClient

from app.api.record_deleted_http_error import record_deleted_http_error
from app.core.auth import current_active_user
from app.core.dish_not_found_error import DishNotFoundError
from app.core.food_log_constants import MAX_UPLOAD_BYTES, MAX_UPLOAD_PIXELS
from app.core.media_not_found_error import MediaNotFoundError
from app.core.media_storage_unavailable_error import MediaStorageUnavailableError
from app.core.record_deleted_error import RecordDeletedError
from app.core.rate_limit import check_read_rate_limit, check_upload_rate_limit, check_write_rate_limit
from app.core.storage import get_storage
from app.core.visit_not_found_error import VisitNotFoundError
from app.models.user.user import User
from app.schemas.food_log.media_response import MediaResponse
from app.services.food_log import media_service

router = APIRouter(tags=["media"], dependencies=[Depends(current_active_user)])

_VISIT_NOT_FOUND = "Visit not found"
_DISH_NOT_FOUND = "Dish not found"
_MEDIA_NOT_FOUND = "Photo not found"


@router.post(
    "/visits/{visit_id}/media",
    response_model=MediaResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(check_upload_rate_limit)],
)
async def upload_media(
    visit_id: uuid.UUID,
    response: Response,
    file: UploadFile = File(),
    client_id: uuid.UUID = Form(),
    dish_id: uuid.UUID | None = Form(default=None),
    taken_at: dt.datetime | None = Form(default=None),
    user: User = Depends(current_active_user),
    storage: StorageClient = Depends(get_storage),
) -> MediaResponse:
    if taken_at is not None and taken_at.tzinfo is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="taken_at must include a time zone offset")
    content = await read_upload_or_reject(
        file,
        MAX_UPLOAD_BYTES,
        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
        detail=image_too_large_reason(MAX_UPLOAD_BYTES),
    )
    try:
        media, created = await media_service.upload(
            user.id,
            visit_id,
            content=content,
            declared_content_type=file.content_type,
            client_id=client_id,
            dish_id=dish_id,
            taken_at=taken_at,
            storage=storage,
        )
    except VisitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_VISIT_NOT_FOUND) from exc
    except DishNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_DISH_NOT_FOUND) from exc
    except MediaNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_MEDIA_NOT_FOUND) from exc
    except RecordDeletedError as exc:
        raise record_deleted_http_error("photo") from exc
    except MediaStorageUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Photo storage is unavailable") from exc
    except ImageRejected as exc:
        too_large = exc.reason in (image_too_large_reason(MAX_UPLOAD_BYTES), str(ImagePixelLimitError(MAX_UPLOAD_PIXELS)))
        code = status.HTTP_413_CONTENT_TOO_LARGE if too_large else status.HTTP_415_UNSUPPORTED_MEDIA_TYPE
        raise HTTPException(status_code=code, detail=exc.reason) from exc
    if not created:
        response.status_code = status.HTTP_200_OK
    return media


@router.get("/visits/{visit_id}/media", response_model=list[MediaResponse], dependencies=[Depends(check_read_rate_limit)])
async def list_media(
    visit_id: uuid.UUID, user: User = Depends(current_active_user), storage: StorageClient = Depends(get_storage),
) -> list[MediaResponse]:
    try:
        return await media_service.list_for_visit(user.id, visit_id, storage)
    except VisitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_VISIT_NOT_FOUND) from exc


@router.delete("/media/{media_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(check_write_rate_limit)])
async def delete_media(
    media_id: uuid.UUID, user: User = Depends(current_active_user), storage: StorageClient = Depends(get_storage),
) -> None:
    try:
        await media_service.delete(user.id, media_id, storage)
    except MediaNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_MEDIA_NOT_FOUND) from exc
