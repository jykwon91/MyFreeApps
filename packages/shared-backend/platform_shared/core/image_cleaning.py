"""Pure-function image cleaning for user-uploaded photos.

- Type by content sniffing, not extension; allowlist image/jpeg, image/png, image/heic.
- Decode and re-encode every image, dropping EXIF (incl. GPS), XMP and ICC blocks, after rotating
  the pixels by the EXIF orientation and converting colours to sRGB.
- Size and pixel caps (the pixel cap is checked from the header, before any pixel is allocated).
- HEIC is decoded with pillow-heif and stored as JPEG, because browsers cannot display HEIC. The
  returned ``content_type`` is always the stored format.

No I/O, no DB, no network. The caller runs the byte stream through ``process_image`` before persisting,
off the event loop (``asyncio.to_thread``): re-encoding a large photo blocks for seconds.

An app that imports this module declares ``pillow`` and ``pillow-heif`` in its own dependencies.
"""
from __future__ import annotations

import io
import logging
import re

from PIL import Image, ImageOps, UnidentifiedImageError
from pillow_heif import register_heif_opener

from platform_shared.core.image_cleaning_constants import (
    ALLOWED_PHOTO_MIME_TYPES,
    DECODED_FORMAT_ALIASES,
    DEFAULT_MAX_IMAGE_BYTES,
    DEFAULT_MAX_IMAGE_PIXELS,
    EXTENSION_FOR_MIME,
    MIME_TO_PIL_FORMAT,
    OUTPUT_FORMAT,
    PIL_FORMAT_TO_MIME,
)
from platform_shared.core.image_color import flatten_alpha, to_srgb
from platform_shared.core.image_pixel_limit import ensure_within_pixel_limit
from platform_shared.core.image_pixel_limit_error import ImagePixelLimitError
from platform_shared.core.image_rejected import ImageRejected
from platform_shared.core.image_rejection_messages import (
    IMAGE_PROCESSING_FAILED_REASON,
    IMAGE_UNDECODABLE_REASON,
)
from platform_shared.core.processed_image import ProcessedImage
from platform_shared.core.upload_size_message import exceeds_limit_message

logger = logging.getLogger(__name__)

# Pillow has no HEIC decoder of its own; this registers pillow-heif's opener
# so `Image.open` can read HEIC/HEIF (decoded format name "HEIF").
register_heif_opener()

_FILE_EXTENSION = re.compile(r"\.[A-Za-z0-9]{1,5}$")


def image_too_large_reason(max_bytes: int = DEFAULT_MAX_IMAGE_BYTES) -> str:
    """The ``ImageRejected`` reason for a file over ``max_bytes``."""
    return exceeds_limit_message("file", max_bytes)


def sniff_content_type(content: bytes) -> str | None:
    """Return the sniffed MIME type, or None if unrecognised.

    Header-byte sniffing covering exactly the allowlisted formats. Kept
    separate from `process_image` so unit tests can exercise it directly.
    """
    if len(content) < 12:
        return None

    # JPEG: starts with FF D8 FF. Any third-byte variant counts.
    if content[0:3] == b"\xff\xd8\xff":
        return "image/jpeg"

    # PNG: 89 50 4E 47 0D 0A 1A 0A
    if content[0:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"

    # HEIC: ISO BMFF container with `ftypheic`/`ftypheix`/`ftyphevc`/`ftypmif1`
    # at offset 4 (the 4-byte size prefix sits at 0..3). MIF1 is the brand
    # most modern iPhones write for HEIC.
    if content[4:8] == b"ftyp":
        brand = content[8:12]
        if brand in (b"heic", b"heix", b"hevc", b"mif1", b"heim", b"heis"):
            return "image/heic"

    return None


def stored_content_type(sniffed: str) -> str:
    """Return the MIME type of the bytes `strip_metadata` writes for `sniffed` input."""
    pil_format = MIME_TO_PIL_FORMAT[sniffed]
    return PIL_FORMAT_TO_MIME[OUTPUT_FORMAT.get(pil_format, pil_format)]


def filename_for_content_type(filename: str, content_type: str) -> str:
    """Give `filename` the extension of the format actually stored.

    Replaces the final extension (appends one when there is none), so a HEIC
    upload stored as JPEG gets a `.jpg` storage key instead of keeping `.heic`.
    """
    extension = EXTENSION_FOR_MIME.get(content_type)
    if extension is None:
        return filename
    return _FILE_EXTENSION.sub("", filename) + extension


def process_image(
    content: bytes,
    declared_content_type: str | None = None,
    *,
    max_bytes: int = DEFAULT_MAX_IMAGE_BYTES,
    max_pixels: int = DEFAULT_MAX_IMAGE_PIXELS,
) -> ProcessedImage:
    """Validate, sniff, EXIF-strip, and re-encode an uploaded image.

    Args:
        content: The raw bytes from the request body.
        declared_content_type: Optional Content-Type header from the request,
            used only in the rejection message: the sniffed type wins.
        max_bytes: Largest accepted upload.
        max_pixels: Largest accepted ``width * height``.

    Returns:
        ProcessedImage with the cleaned bytes and the MIME type of those
        bytes. HEIC input comes back as image/jpeg.

    Raises:
        ImageRejected: on size, format, or decode failure.
    """
    if not content:
        raise ImageRejected("empty file")
    if len(content) > max_bytes:
        raise ImageRejected(image_too_large_reason(max_bytes))

    sniffed = sniff_content_type(content)
    if sniffed is None or sniffed not in ALLOWED_PHOTO_MIME_TYPES:
        raise ImageRejected(
            f"unsupported file type (sniffed={sniffed!r}, declared={declared_content_type!r})",
        )

    return strip_metadata(content, sniffed, max_pixels=max_pixels)


def strip_metadata(
    content: bytes,
    content_type: str,
    *,
    max_pixels: int = DEFAULT_MAX_IMAGE_PIXELS,
) -> ProcessedImage:
    """Decode the image and re-encode it without EXIF / GPS / XMP / ICC metadata.

    The output is in the input's format, except HEIC, which is written as JPEG;
    the returned `content_type` is the format of the returned bytes. Colours are
    converted to sRGB and the output carries no profile.

    Raises ImageRejected when the bytes can't be decoded, decode to a different
    format than `content_type`, or exceed the pixel cap — callers must reject the
    upload rather than store the original bytes.
    """
    # Decoding also validates that the bytes are a real image and not, say, a
    # polyglot file with a JPEG header glued to a payload.
    try:
        with Image.open(io.BytesIO(content)) as image:
            # Check the size from the header before decoding, so an oversized
            # image is refused without allocating its pixels.
            try:
                ensure_within_pixel_limit(image.width, image.height, max_pixels)
            except ImagePixelLimitError as exc:
                raise ImageRejected(str(exc)) from exc

            decoded = (image.format or "").upper()
            pil_format = DECODED_FORMAT_ALIASES.get(decoded, decoded)
            expected = MIME_TO_PIL_FORMAT.get(content_type)
            if expected is None or pil_format != expected:
                raise ImageRejected(
                    f"sniffed MIME does not match decoded format "
                    f"(sniffed={content_type!r}, decoded={decoded!r})",
                )

            icc_profile = image.info.get("icc_profile")
            image.load()
            # The EXIF block (and its Orientation tag) is dropped below, so
            # rotate the pixels now or a phone photo is stored sideways.
            ImageOps.exif_transpose(image, in_place=True)
            to_srgb(image, icc_profile)

            # Pillow writes EXIF, ICC, XMP and similar blocks from `info` for
            # some formats (PNG iCCP, WebP exif/xmp/icc), so empty it, keeping
            # only the transparency key a palette image needs.
            image.info = {k: v for k, v in image.info.items() if k == "transparency"}

            output_format = OUTPUT_FORMAT.get(pil_format, pil_format)
            save_kwargs: dict[str, object] = {"format": output_format}
            if output_format == "JPEG":
                image = flatten_alpha(image)
                save_kwargs["quality"] = 90
                save_kwargs["optimize"] = True
                # Setting `exif=b""` is the canonical way to wipe an existing
                # EXIF block.
                save_kwargs["exif"] = b""
            elif output_format == "WEBP":
                save_kwargs["quality"] = 90
            buffer = io.BytesIO()
            image.save(buffer, **save_kwargs)
            return ProcessedImage(
                content=buffer.getvalue(),
                content_type=stored_content_type(content_type),
            )
    except UnidentifiedImageError as exc:
        logger.warning("Image rejected: Pillow couldn't identify it: %s", exc)
        raise ImageRejected(IMAGE_UNDECODABLE_REASON) from exc
    except ImageRejected:
        raise
    except Exception as exc:  # noqa: BLE001 - PIL throws a wide variety
        logger.warning("Image rejected: processing failed", exc_info=True)
        raise ImageRejected(IMAGE_PROCESSING_FAILED_REASON) from exc
