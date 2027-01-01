"""Clean and resize an uploaded photo, one at a time per process.

Decoding a large photo takes tens of megabytes to a few hundred, and the API runs two workers in a container
with a fixed memory limit. A slot of one keeps a burst of uploads from decoding side by side: the others wait
(their request bytes are already capped). The work runs on its own single thread, so it never takes the
default thread pool that other blocking work uses, and the slot is held until that thread is done even when
the request is cancelled, so a cancelled upload can't leave a decode running beside the next one.
"""
import asyncio
from concurrent.futures import ThreadPoolExecutor

from platform_shared.core.image_cleaning import image_too_large_reason, process_image
from platform_shared.core.image_pixel_limit_error import ImagePixelLimitError
from platform_shared.core.image_rejected import ImageRejected
from platform_shared.core.processed_image import ProcessedImage
from platform_shared.core.run_to_completion import run_to_completion

from app.core.food_log_constants import MAX_UPLOAD_BYTES, MAX_UPLOAD_PIXELS
from app.core.photo_too_large_error import PhotoTooLargeError
from app.core.photo_variants import PhotoVariants
from app.services.food_log import image_variants

_slot = asyncio.Semaphore(1)
_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="photo")


def _clean_and_resize(content: bytes, declared_content_type: str | None) -> PhotoVariants:
    cleaned: ProcessedImage = process_image(
        content, declared_content_type, max_bytes=MAX_UPLOAD_BYTES, max_pixels=MAX_UPLOAD_PIXELS,
    )
    return image_variants.make_variants(cleaned)


async def clean_and_resize(content: bytes, declared_content_type: str | None) -> PhotoVariants:
    """Raises ``PhotoTooLargeError`` over the byte or pixel cap, ``ImageRejected`` for any other file we don't accept."""
    if len(content) > MAX_UPLOAD_BYTES:
        raise PhotoTooLargeError(image_too_large_reason(MAX_UPLOAD_BYTES))
    async with _slot:
        loop = asyncio.get_running_loop()
        try:
            return await run_to_completion(loop.run_in_executor(_executor, _clean_and_resize, content, declared_content_type))
        except ImageRejected as exc:
            if isinstance(exc.__cause__, ImagePixelLimitError):
                raise PhotoTooLargeError(exc.reason) from exc
            raise
