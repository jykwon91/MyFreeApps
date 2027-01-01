"""Stops a sync whose chapters are all being rejected the same way by Anthropic.

A 4xx the classifier call gets back is routed as the chapter's fault (CHAPTER:
its attempts are counted, and the third abandons it for good). When the same
4xx error type comes back for several different chapters in a row, it may not
be the chapters: the request we build or the account may be at fault, and
carrying on would abandon every chapter of every source. The streak raises
``ClassifierUnavailableError`` then, so the sync fails as classifier_unavailable
with the error type, and the chapters left are untouched.

From inside one sync the two causes look alike, and any rule on the run's shape
(which videos it spans) changes from sync to sync as finished chapters drop out
of the list. So the rule is shape-free: the chapter that trips the stop keeps
the attempt it was charged, and the other chapters of the run are handed theirs
back. Each stopped sync adds one attempt nobody refunds, so a run of genuinely
bad chapters ends abandoned and the sync moves on.

The accepted cost: each stopped sync charges one chapter one attempt, so a real
provider-wide fault abandons at most one chapter per source per stopped sync, and
only one that has then used all its attempts (``reset_abandoned_chapters`` undoes
it). Likewise a long run of bad chapters holds the good videos behind it back by
about ``MAX_CHAPTER_ATTEMPTS`` syncs per bad chapter (24 syncs for 9 bad ones).

Keyed on Anthropic's ``error.type`` (never the message text); any other outcome
(a success, a different rejection, a passing outage, an unparseable answer)
breaks the streak.
"""
from __future__ import annotations

import logging

from app.core.ingestion_ledger_constants import REPEATED_REJECTION_LIMIT
from app.repositories.game.chapter_claim import ChapterClaim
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
        self._claims: dict[object, ChapterClaim] = {}

    def observe(self, result: ClassificationResult, claim: ChapterClaim) -> None:
        """Record the classifier's answer for the chapter ``claim`` holds.

        Raises ``ClassifierUnavailableError`` when the limit is reached.
        """
        error_type = _rejection_type(result)
        if error_type is None:
            self._error_type = None
            self._claims.clear()
            return
        if error_type != self._error_type:
            self._error_type = error_type
            self._claims = {}
        self._claims[claim.chapter_id] = claim
        if len(self._claims) >= self._limit:
            logger.error(
                "Classifier rejected %d chapters in a row with the same error, stopping the sync: error_type=%s",
                len(self._claims), error_type,
            )
            raise ClassifierUnavailableError(
                [error_type],
                rejected_claims=[c for chapter_id, c in self._claims.items() if chapter_id != claim.chapter_id],
                charges_chapter=True,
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
