"""Limits and format tables for ``platform_shared.core.image_cleaning``."""
from __future__ import annotations

from typing import Final

# Type by content sniffing, never the extension. PDFs are documents, not photos.
ALLOWED_PHOTO_MIME_TYPES: Final[frozenset[str]] = frozenset({"image/jpeg", "image/png", "image/heic"})

# Defaults for the caps ``process_image`` / ``strip_metadata`` enforce on top of a request-body limit.
# The pixel cap defends against decompression bombs (a 100 KB PNG that decodes to 100 000 x 100 000 px).
DEFAULT_MAX_IMAGE_BYTES: Final = 10 * 1024 * 1024
DEFAULT_MAX_IMAGE_PIXELS: Final = 12_000 * 12_000

# PIL formats are not MIME types.
PIL_FORMAT_TO_MIME: Final[dict[str, str]] = {
    "JPEG": "image/jpeg",
    "PNG": "image/png",
    "HEIF": "image/heic",
    "WEBP": "image/webp",
}
MIME_TO_PIL_FORMAT: Final[dict[str, str]] = {mime: fmt for fmt, mime in PIL_FORMAT_TO_MIME.items()}

# Formats re-encoded as something else on the way out: browsers cannot display HEIC.
OUTPUT_FORMAT: Final[dict[str, str]] = {"HEIF": "JPEG"}

EXTENSION_FOR_MIME: Final[dict[str, str]] = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

# Phones write a second image (depth map, HDR gain map) into many JPEGs, and Pillow opens those as
# MPO. They are still JPEGs; only the main image is kept.
DECODED_FORMAT_ALIASES: Final[dict[str, str]] = {"MPO": "JPEG"}
