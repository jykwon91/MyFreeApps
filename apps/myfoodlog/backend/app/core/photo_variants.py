"""A photo cut to its two stored sizes."""
from dataclasses import dataclass


@dataclass(frozen=True)
class PhotoVariants:
    content_type: str
    full: bytes
    thumb: bytes
