"""Raised out of a chapter when the classifier can't work for any chapter."""
from __future__ import annotations

from collections.abc import Iterable

from app.repositories.game.chapter_claim import ChapterClaim


class ClassifierUnavailableError(Exception):
    """Stops the sync: every other chapter would fail the same way.

    A CONFIG failure (a refused key or model) leaves the chapter that hit it untouched. A run of
    identical 4xx rejections (``ClassifierRejectionStreak``) is different: nobody can tell from
    inside one sync whether the chapters or the provider are at fault, so the chapter that tripped
    it is charged its attempt like any rejected chapter (``charges_chapter``), and the claims in
    ``rejected_claims`` (the other chapters of the run, already charged) get theirs back. Every
    such stop therefore leaves at least one attempt unrefunded, so repeated stops end in an
    abandoned chapter instead of a sync that stops at the same place forever.
    """

    def __init__(
        self,
        error_codes: list[str],
        *,
        rejected_claims: Iterable[ChapterClaim] = (),
        charges_chapter: bool = False,
    ) -> None:
        super().__init__(", ".join(error_codes) or "unknown")
        self.error_codes = error_codes
        self.rejected_claims = tuple(rejected_claims)
        self.charges_chapter = charges_chapter
        # Set by ``run_claimed`` when it settles the stop: the net change the stop made to the number of
        # abandoned chapters (+1 for the chapter charged its last attempt, -1 for each one refunded back).
        self.abandoned_delta = 0
