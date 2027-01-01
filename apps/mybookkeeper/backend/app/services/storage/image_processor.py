"""MyBookkeeper's binding of the shared image cleaner (``platform_shared.core.image_cleaning``).

Holds the app's size and pixel caps, which the routes and tests read from here, and passes them to
the shared functions on every call. Everything else is the shared module's: sniffing, EXIF/GPS strip,
re-encode (HEIC stored as JPEG), ``ImageRejected``.
"""
from __future__ import annotations

from platform_shared.core.image_cleaning import (
    filename_for_content_type,
    image_too_large_reason as _too_large_reason,
    process_image as _process_image,
    sniff_content_type,
    stored_content_type,
    strip_metadata as _strip_metadata,
)
from platform_shared.core.image_cleaning_constants import (
    ALLOWED_PHOTO_MIME_TYPES,
    DEFAULT_MAX_IMAGE_BYTES,
    DEFAULT_MAX_IMAGE_PIXELS,
)
from platform_shared.core.image_rejected import ImageRejected
from platform_shared.core.processed_image import ProcessedImage

__all__ = [
    "ALLOWED_PHOTO_MIME_TYPES",
    "MAX_IMAGE_BYTES",
    "MAX_IMAGE_PIXELS",
    "ImageRejected",
    "ProcessedImage",
    "filename_for_content_type",
    "image_too_large_reason",
    "process_image",
    "sniff_content_type",
    "stored_content_type",
    "strip_metadata",
]

MAX_IMAGE_BYTES: int = DEFAULT_MAX_IMAGE_BYTES
MAX_IMAGE_PIXELS: int = DEFAULT_MAX_IMAGE_PIXELS


def image_too_large_reason() -> str:
    """The ``ImageRejected`` reason for a file over ``MAX_IMAGE_BYTES``."""
    return _too_large_reason(MAX_IMAGE_BYTES)


def process_image(content: bytes, declared_content_type: str | None = None) -> ProcessedImage:
    """Validate, sniff, EXIF-strip and re-encode an uploaded image under this app's caps."""
    return _process_image(
        content, declared_content_type, max_bytes=MAX_IMAGE_BYTES, max_pixels=MAX_IMAGE_PIXELS,
    )


def strip_metadata(content: bytes, content_type: str) -> ProcessedImage:
    """Re-encode ``content`` without metadata under this app's pixel cap."""
    return _strip_metadata(content, content_type, max_pixels=MAX_IMAGE_PIXELS)
