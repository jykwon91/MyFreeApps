"""Clean and resize an uploaded photo, one at a time per process.

Decoding a large photo takes tens of megabytes to a few hundred, and the API runs two workers in a container
with a fixed memory limit. A slot of one keeps a burst of uploads from decoding side by side: the others wait
(their request bytes are already capped), and the work runs on a thread so the event loop keeps serving.
"""
import asyncio

from platform_shared.core.image_cleaning import process_image

from app.core.food_log_constants import MAX_UPLOAD_BYTES, MAX_UPLOAD_PIXELS
from app.core.photo_variants import PhotoVariants
from app.services.food_log import image_variants

_slot = asyncio.Semaphore(1)


def _clean_and_resize(content: bytes, declared_content_type: str | None) -> PhotoVariants:
    cleaned = process_image(
        content, declared_content_type, max_bytes=MAX_UPLOAD_BYTES, max_pixels=MAX_UPLOAD_PIXELS,
    )
    return image_variants.make_variants(cleaned)


async def clean_and_resize(content: bytes, declared_content_type: str | None) -> PhotoVariants:
    """Raises ``ImageRejected`` for a file that isn't a photo we accept (size, type, pixels or undecodable)."""
    async with _slot:
        return await asyncio.to_thread(_clean_and_resize, content, declared_content_type)
