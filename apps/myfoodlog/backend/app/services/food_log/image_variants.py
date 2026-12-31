"""The two stored sizes of a photo, cut from bytes ``image_cleaning`` already stripped of EXIF and GPS."""
import io

from PIL import Image
from platform_shared.core.processed_image import ProcessedImage

from app.core.food_log_constants import MEDIA_FULL_MAX_EDGE, MEDIA_JPEG_QUALITY, MEDIA_THUMB_MAX_EDGE
from app.core.photo_variants import PhotoVariants

_FORMAT_FOR_TYPE = {"image/jpeg": "JPEG", "image/png": "PNG"}


def _encoded(image: Image.Image, content_type: str) -> bytes:
    out = io.BytesIO()
    if content_type == "image/jpeg":
        image.convert("RGB").save(out, format="JPEG", quality=MEDIA_JPEG_QUALITY, optimize=True, exif=b"")
    else:
        image.save(out, format=_FORMAT_FOR_TYPE[content_type], optimize=True)
    return out.getvalue()


def make_variants(cleaned: ProcessedImage) -> PhotoVariants:
    """Both sizes from one decode. The image is not loaded first: ``thumbnail`` asks a JPEG decoder for a
    reduced-size decode (1/2, 1/4 or 1/8 scale), so a large photo never becomes a full-size bitmap here. The
    thumbnail is cut from the already reduced full size. Neither is ever scaled up."""
    with Image.open(io.BytesIO(cleaned.content)) as image:
        image.thumbnail((MEDIA_FULL_MAX_EDGE, MEDIA_FULL_MAX_EDGE), Image.Resampling.LANCZOS)
        full = _encoded(image, cleaned.content_type)
        image.thumbnail((MEDIA_THUMB_MAX_EDGE, MEDIA_THUMB_MAX_EDGE), Image.Resampling.LANCZOS)
        thumb = _encoded(image, cleaned.content_type)
    return PhotoVariants(content_type=cleaned.content_type, full=full, thumb=thumb)
