"""Stops a sync whose chapters are all being rejected the same way by Anthropic.

A 4xx the classifier call gets back is routed as the chapter's fault (CHAPTER:
its attempts are counted, and the third abandons it for good). When the same
4xx error type comes back for several different chapters in a row, it is not
the chapters: the request we build or the account is at fault, and carrying on
would abandon every chapter of every source. The streak raises
``ClassifierUnavailableError`` then, so the sync fails as classifier_unavailable
with the error type, and the chapters left are untouched. When the rejected
chapters span more than one video the fault is provider-wide: the chapters
rejected before the stop are named on the error so their attempts are handed
back. When they are all one video's, the chapters keep their attempts (the
normal accounting abandons them), so a bad video cannot block those behind it.

Keyed on Anthropic's ``error.type`` (never the message text); any other outcome
(a success, a different rejection, a passing outage, an unparseable answer)
breaks the streak.
"""
from __future__ import annotations

import logging

from app.core.ingestion_ledger_constants import REPEATED_REJECTION_LIMIT
from app.services.classification.classification_result import ClassificationResult
from app.services.classification.classifier_failure_kind import ClassifierFailureKind
from app.services.ingestion.classifier_unavailable_error import ClassifierUnavailableError

logger = logging.getLogger(__name__)

_FIRST_CLIENT_ERROR_STATUS = 400
_FIRST_SERVER_ERROR_STATUS = 500


class ClassifierRejectionStreak:
    """One per sync: the chapters in a row rejected with the same 4xx error type."""

    def __init__(self, limit: int = REPEATED_REJECTION_LIMIT) -> None:
        self._limit = limit
        self._error_type: str | None = None
        self._chapters: set[tuple[str, int]] = set()

    def observe(self, result: ClassificationResult, chapter: tuple[str, int]) -> None:
        """Record the classifier's answer for ``chapter`` (video id, start second).

        Raises ``ClassifierUnavailableError`` when the limit is reached.
        """
        error_type = _rejection_type(result)
        if error_type is None:
            self._error_type = None
            self._chapters.clear()
            return
        if error_type != self._error_type:
            self._error_type = error_type
            self._chapters = set()
        self._chapters.add(chapter)
        if len(self._chapters) >= self._limit:
            logger.error(
                "Classifier rejected %d chapters in a row with the same error, stopping the sync: error_type=%s",
                len(self._chapters), error_type,
            )
            if len({video_id for video_id, _ in self._chapters}) == 1:
                # One video's chapters being refused is that video's doing: they keep their
                # attempts (and are abandoned at the last) so the sync can move past them.
                raise ClassifierUnavailableError([error_type], chapter_at_fault=True)
            raise ClassifierUnavailableError(
                [error_type], rejected_chapters=sorted(self._chapters - {chapter})
            )


def _rejection_type(result: ClassificationResult) -> str | None:
    """Anthropic's error type when the call was refused with a 4xx as this chapter's fault, else None."""
    if (
        result.success
        or result.failure_kind is not ClassifierFailureKind.CHAPTER
        or result.api_status is None
        or not _FIRST_CLIENT_ERROR_STATUS <= result.api_status < _FIRST_SERVER_ERROR_STATUS
        or not result.error_codes
    ):
        return None
    return result.error_codes[0]
