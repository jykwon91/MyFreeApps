"""Raised out of a chapter when the classifier can't work for any chapter (a CONFIG failure)."""
from __future__ import annotations

from collections.abc import Iterable


class ClassifierUnavailableError(Exception):
    """Stops the sync: every other chapter would fail the same way.

    ``rejected_chapters`` (video id, start second) are chapters this sync already
    charged an attempt for the same fault before it was recognised as one; they
    get that attempt back.
    """

    def __init__(self, error_codes: list[str], *, rejected_chapters: Iterable[tuple[str, int]] = ()) -> None:
        super().__init__(", ".join(error_codes) or "unknown")
        self.error_codes = error_codes
        self.rejected_chapters = tuple(rejected_chapters)
