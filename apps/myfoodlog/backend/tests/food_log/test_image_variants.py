"""The two stored sizes: scaled down never up, aspect kept, no metadata."""
from __future__ import annotations

import io

from food_log_support import has_exif_or_gps, jpeg_with_gps, png_bytes
from PIL import Image
from platform_shared.core.image_cleaning import process_image

from app.core.food_log_constants import MEDIA_FULL_MAX_EDGE, MEDIA_THUMB_MAX_EDGE
from app.services.food_log.image_variants import make_variants


def _size(content: bytes) -> tuple[int, int]:
    with Image.open(io.BytesIO(content)) as image:
        return image.size


def test_a_large_photo_is_cut_to_both_sizes_keeping_its_shape() -> None:
    variants = make_variants(process_image(jpeg_with_gps((4000, 3000))))

    assert _size(variants.full) == (MEDIA_FULL_MAX_EDGE, 1200)
    assert _size(variants.thumb) == (MEDIA_THUMB_MAX_EDGE, 300)
    assert variants.content_type == "image/jpeg"
    assert not has_exif_or_gps(variants.full)
    assert not has_exif_or_gps(variants.thumb)


def test_a_small_photo_is_not_enlarged() -> None:
    variants = make_variants(process_image(png_bytes((200, 100))))

    assert _size(variants.full) == (200, 100)
    assert _size(variants.thumb) == (200, 100)
    assert variants.content_type == "image/png"


def test_a_portrait_photo_is_limited_by_its_height() -> None:
    variants = make_variants(process_image(jpeg_with_gps((1500, 3000))))

    assert _size(variants.full) == (800, MEDIA_FULL_MAX_EDGE)
    assert _size(variants.thumb) == (200, MEDIA_THUMB_MAX_EDGE)
