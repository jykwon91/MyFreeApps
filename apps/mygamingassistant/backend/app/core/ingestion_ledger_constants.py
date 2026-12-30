"""Outcomes and tuning for the ingestion ledger (``ingestion_video`` / ``ingestion_chapter``, migration 0071)."""
from __future__ import annotations

from datetime import timedelta
from typing import Final

from app.core.source_sync_job_constants import STALE_AFTER

# Width of ``lineup.youtube_video_id``; the ledger keys on the same value.
YOUTUBE_VIDEO_ID_MAX_LENGTH: Final = 20

# A chapter's ledger row: ``claimed`` while one sync works on it, then
# ``lineup`` (a lineup row was made) or ``skipped`` (judged not a lineup). An
# attempt that failed (ffmpeg, storage, the database, the classifier call)
# leaves ``failed`` for the next sync to retry, or ``abandoned`` once the
# chapter has had MAX_CHAPTER_ATTEMPTS.
OUTCOME_CLAIMED: Final = "claimed"
OUTCOME_LINEUP: Final = "lineup"
OUTCOME_SKIPPED: Final = "skipped"
OUTCOME_FAILED: Final = "failed"
OUTCOME_ABANDONED: Final = "abandoned"

INGESTION_CHAPTER_OUTCOMES: Final[tuple[str, ...]] = (
    OUTCOME_CLAIMED,
    OUTCOME_LINEUP,
    OUTCOME_SKIPPED,
    OUTCOME_FAILED,
    OUTCOME_ABANDONED,
)
# A chapter in these is done: no sync works on it again.
FINISHED_OUTCOMES: Final[tuple[str, ...]] = (OUTCOME_LINEUP, OUTCOME_SKIPPED, OUTCOME_ABANDONED)

# Claims a chapter gets before it is abandoned. A sync that died holding one,
# and a classifier failure this chapter caused (CHAPTER), count; a passing
# classifier outage (TRANSIENT) or config fault (CONFIG) doesn't. So a chapter
# that always fails can't make every sync re-download its video, pay for its
# classification, and fail the sync when it is the only video left, forever.
MAX_CHAPTER_ATTEMPTS: Final = 3
# Chapters in a row, each rejected by Anthropic with the same 4xx error type
# (a 400 ``invalid_request_error`` from a bad request of ours, low credit
# balance), after which the sync stops as classifier_unavailable. One chapter's
# bad image rejects one chapter; the same rejection on this many different
# chapters is the request or the account, and would otherwise abandon every
# chapter of every source (MAX_CHAPTER_ATTEMPTS), which is final.
REPEATED_REJECTION_LIMIT: Final = 3
# Column width of ``ingestion_chapter.outcome``.
OUTCOME_MAX_LENGTH: Final = 10

# A claim older than this belongs to a sync that died mid-chapter (the same
# window after which its job is marked stale) and may be taken over. A live
# sync holds a claim through frame extraction and one classifier call, and
# renews it before its two uploads and the insert.
CLAIM_LEASE: Final = STALE_AFTER

# An abandoned chapter's leftover ``pending/`` objects are swept only once its row has been
# untouched this long, so a chapter an operator has just reset (or a sync still finishing it)
# is never swept from under it.
ABANDONED_SWEEP_IDLE: Final = timedelta(days=1)
