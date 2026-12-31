"""Who wrote a dish: the extractor (from a spoken note) or the owner."""
from enum import StrEnum


class DishSource(StrEnum):
    EXTRACTED = "extracted"
    MANUAL = "manual"
