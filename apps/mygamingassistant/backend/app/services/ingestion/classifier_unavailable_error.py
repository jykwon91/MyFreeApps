"""Raised out of a chapter when the classifier can't work for any chapter (a CONFIG failure)."""
from __future__ import annotations

from collections.abc import Iterable


class ClassifierUnavailableError(Exception):
    """Stops the sync: every other chapter would fail the same way.

    ``rejected_chapters`` (video id, start second) are chapters this sync already
    charged an attempt for the same provider-wide fault before it was recognised
    as one; they get that attempt back. ``chapter_at_fault`` is set when the stop
    is the chapters' own doing (a run of rejections confined to one video): the
    chapter that tripped it is charged its attempt like any failed chapter.
    """

    def __init__(
        self,
        error_codes: list[str],
        *,
        rejected_chapters: Iterable[tuple[str, int]] = (),
        chapter_at_fault: bool = False,
    ) -> None:
        super().__init__(", ".join(error_codes) or "unknown")
        self.error_codes = error_codes
        self.rejected_chapters = tuple(rejected_chapters)
        self.chapter_at_fault = chapter_at_fault
