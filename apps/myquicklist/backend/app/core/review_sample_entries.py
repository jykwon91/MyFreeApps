"""Neutral sample notes for a review account, already sorted onto the starter lists.

Seeded with no categorizer call. The list names are the starter lists' (app.core.starter_lists).
"""
import uuid
from typing import Final

from app.core.consume_tag import ConsumeTag
from app.core.review_sample_entry import ReviewSampleEntry

# What the categorizer would have reported for these already-sorted notes.
REVIEW_SAMPLE_CONFIDENCE: Final = 0.95

REVIEW_SAMPLE_ENTRIES: Final[tuple[ReviewSampleEntry, ...]] = (
    ReviewSampleEntry(uuid.UUID("5d1a0c7e-0001-4b6f-9a10-7e3c2f1b0001"), "Groceries", "Oat milk"),
    ReviewSampleEntry(uuid.UUID("5d1a0c7e-0002-4b6f-9a10-7e3c2f1b0002"), "Groceries", "Eggs, a dozen"),
    ReviewSampleEntry(uuid.UUID("5d1a0c7e-0003-4b6f-9a10-7e3c2f1b0003"), "Groceries", "Whole wheat bread"),
    ReviewSampleEntry(uuid.UUID("5d1a0c7e-0004-4b6f-9a10-7e3c2f1b0004"), "Groceries", "Dish soap"),
    ReviewSampleEntry(
        uuid.UUID("5d1a0c7e-0005-4b6f-9a10-7e3c2f1b0005"),
        "App ideas",
        "A shared packing checklist that remembers what you forgot on the last trip",
    ),
    ReviewSampleEntry(
        uuid.UUID("5d1a0c7e-0006-4b6f-9a10-7e3c2f1b0006"),
        "App ideas",
        "A tiny habit tracker that only asks one question a day",
    ),
    ReviewSampleEntry(
        uuid.UUID("5d1a0c7e-0007-4b6f-9a10-7e3c2f1b0007"),
        "To watch and listen",
        "A documentary about how bridges are built",
        ConsumeTag.MOVIE,
    ),
    ReviewSampleEntry(
        uuid.UUID("5d1a0c7e-0008-4b6f-9a10-7e3c2f1b0008"),
        "To watch and listen",
        "A podcast episode on the history of maps",
        ConsumeTag.PODCAST,
    ),
    ReviewSampleEntry(
        uuid.UUID("5d1a0c7e-0009-4b6f-9a10-7e3c2f1b0009"),
        "Car camping ideas",
        "Pack a small stove and a gallon of water for the next trip",
    ),
    ReviewSampleEntry(
        uuid.UUID("5d1a0c7e-000a-4b6f-9a10-7e3c2f1b000a"),
        "Software engineering solutions",
        "Use git bisect to find the commit that broke a test",
    ),
)
