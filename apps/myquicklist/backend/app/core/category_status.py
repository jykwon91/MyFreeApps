"""Where an entry stands with the categorizer.

PENDING: saved, waiting for (or in) a categorizer call.
SORTED: the categorizer put it in a list.
CORRECTED: the owner moved it; the move is a few-shot example for later calls.
FAILED: the call failed or was unsure; the entry stays on its current list (Unsorted for a new note) until a retry.
"""
from enum import StrEnum


class CategoryStatus(StrEnum):
    PENDING = "pending"
    SORTED = "sorted"
    CORRECTED = "corrected"
    FAILED = "failed"
