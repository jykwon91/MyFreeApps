"""Photo rows to response shapes; the URLs are signed by the caller's storage client."""
from datetime import datetime, timedelta, timezone

from platform_shared.core.storage import StorageClient

from app.core.food_log_constants import MEDIA_URL_TTL_SECONDS
from app.core.media_status import MediaStatus
from app.models.food_log.visit_media import VisitMedia
from app.schemas.food_log.media_export_row import MediaExportRow
from app.schemas.food_log.media_response import MediaResponse


def to_response(media: VisitMedia, storage: StorageClient, *, now: datetime | None = None) -> MediaResponse:
    """The photo with short-lived signed URLs for both sizes; a pending photo has none."""
    ready = media.status == MediaStatus.READY.value
    issued = now or datetime.now(timezone.utc)
    return MediaResponse(
        id=media.id,
        client_id=media.client_id,
        visit_id=media.visit_id,
        dish_id=media.dish_id,
        content_type=media.content_type,
        size_bytes=media.size_bytes,
        taken_at=media.taken_at,
        status=media.status,
        url=storage.generate_presigned_url(media.storage_key, MEDIA_URL_TTL_SECONDS) if ready else None,
        thumb_url=storage.generate_presigned_url(media.thumb_key, MEDIA_URL_TTL_SECONDS) if ready else None,
        expires_at=issued + timedelta(seconds=MEDIA_URL_TTL_SECONDS) if ready else None,
        created_at=media.created_at,
    )


def to_export_row(media: VisitMedia, *, file: str | None, thumb_file: str | None) -> MediaExportRow:
    return MediaExportRow(
        id=media.id,
        client_id=media.client_id,
        visit_id=media.visit_id,
        dish_id=media.dish_id,
        content_type=media.content_type,
        size_bytes=media.size_bytes,
        taken_at=media.taken_at,
        created_at=media.created_at,
        file=file,
        thumb_file=thumb_file,
    )
