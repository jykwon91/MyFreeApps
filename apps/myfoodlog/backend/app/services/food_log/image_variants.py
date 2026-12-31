"""The two stored sizes of a photo, cut from bytes ``image_cleaning`` already stripped of EXIF and GPS."""
import io
from PIL import Image
from platform_shared.core.processed_image import ProcessedImage

from app.core.food_log_constants import MEDIA_FULL_MAX_EDGE, MEDIA_JPEG_QUALITY, MEDIA_THUMB_MAX_EDGE
from app.core.photo_variants import PhotoVariants

_FORMAT_FOR_TYPE = {"image/jpeg": "JPEG", "image/png": "PNG"}


def _resized(content: bytes, content_type: str, max_edge: int) -> bytes:
    """``content`` scaled down to fit ``max_edge`` on its long side (never up), re-encoded without metadata."""
    with Image.open(io.BytesIO(content)) as image:
        image.load()
        image.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        if content_type == "image/jpeg":
            image.convert("RGB").save(out, format="JPEG", quality=MEDIA_JPEG_QUALITY, optimize=True, exif=b"")
        else:
            image.save(out, format=_FORMAT_FOR_TYPE[content_type], optimize=True)
        return out.getvalue()


def make_variants(cleaned: ProcessedImage) -> PhotoVariants:
    return PhotoVariants(
        content_type=cleaned.content_type,
        full=_resized(cleaned.content, cleaned.content_type, MEDIA_FULL_MAX_EDGE),
        thumb=_resized(cleaned.content, cleaned.content_type, MEDIA_THUMB_MAX_EDGE),
    )
