"""Which videos and chapters a sync still has to ingest, and the claim around each chapter.

Ingestion works per chapter, so its dedup does too: ``ingestion_chapter``
holds one row per (video, chapter start) across every source. A sync claims a
chapter before any frame or Claude work and finishes the claim when the
chapter is done, so two sources listing the same video never both ingest a
chapter, and a sync that dies partway through a video leaves the rest of its
chapters for the next sync. A chapter that keeps failing is abandoned after
``MAX_CHAPTER_ATTEMPTS``. See ``app/models/game/ingestion_chapter.py``.
"""
from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable, Collection
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ingestion_ledger_constants import OUTCOME_ABANDONED
from app.repositories.game import ingestion_ledger_repo, lineup_repo
from app.repositories.game.chapter_abandoned_error import ChapterAbandonedError
from app.repositories.game.chapter_claim import ChapterClaim
from app.repositories.game.chapter_claim_lost_error import ChapterClaimLostError
from app.services.ingestion.chapter_outcome import ChapterOutcome
from app.services.ingestion.chapter_run import ChapterRun
from app.services.ingestion.classifier_unavailable_error import ClassifierUnavailableError
from app.services.ingestion.chapter_parser import Chapter

logger = logging.getLogger(__name__)


async def videos_to_skip(db: AsyncSession, video_ids: Collection[str]) -> set[str]:
    """The listed videos a sync leaves alone.

    A complete video, and a video that has lineups but no ``ingestion_video``
    row: its lineups came some other way (ingested before the ledger existed,
    a hand-made batch, the pack), whose chapter starts need not match the
    video's YouTube chapters, so ingesting it again would duplicate them.
    """
    completion = await ingestion_ledger_repo.video_completion(db, video_ids)
    with_lineups = await lineup_repo.get_ingested_video_ids(db, list(video_ids))
    complete = {video_id for video_id, done in completion.items() if done}
    return complete | (with_lineups - completion.keys())


async def start_video(db: AsyncSession, video_id: str) -> None:
    """Track the video from its first lineup chapter on (another source may have already)."""
    await ingestion_ledger_repo.start_video(db, video_id)


async def chapters_to_ingest(db: AsyncSession, video_id: str, chapters: list[Chapter]) -> list[Chapter]:
    """The chapters still to do: not finished by an earlier sync, nor held by a live one."""
    unavailable = await ingestion_ledger_repo.unavailable_chapter_starts(db, video_id, now=_now())
    return [chapter for chapter in chapters if chapter.start_seconds not in unavailable]


async def complete_if_done(db: AsyncSession, video_id: str, chapters: list[Chapter]) -> None:
    """Mark the video complete when every one of its lineup chapters is done.

    A video with no lineup chapters stays incomplete: its creator may add
    chapters later, and the next sync looks again.
    """
    if not chapters:
        return
    done = await ingestion_ledger_repo.finished_chapter_starts(db, video_id)
    if all(chapter.start_seconds in done for chapter in chapters):
        await ingestion_ledger_repo.complete_video(db, video_id, now=_now())


async def renew(db: AsyncSession, claim: ChapterClaim) -> None:
    """Restart the claim's lease before the uploads, so no other sync can take the chapter over
    while this one writes its frames (their keys are per chapter). Raises
    ``ChapterClaimLostError`` when it was already taken over."""
    await ingestion_ledger_repo.renew_claim(db, claim, now=_now())


async def run_claimed(
    db: AsyncSession,
    video_id: str,
    chapter: Chapter,
    process: Callable[[ChapterClaim], Awaitable[ChapterOutcome]],
) -> ChapterRun:
    """Claim the chapter, run ``process`` with the claim, then finish the claim.

    ``process`` finishes a LINEUP claim itself (with the lineup insert); a
    SKIPPED one is finished here; a FAILED or UNCLASSIFIABLE one (or ``process``
    raising) is left for a retry, or abandoned at its last attempt; an
    UNJUDGED one, or ``ClassifierUnavailableError`` (re-raised to stop the
    sync), is left for a retry without using an attempt — except a stop on a
    repeated rejection (``charges_chapter``), which charges the chapter that
    tripped it like any failed chapter and hands back the attempt of each
    other chapter of the run. Any of these whose
    claim was lost meanwhile is TAKEN, so it isn't counted as done. TAKEN,
    without running ``process``, when the chapter isn't ours to do, and when
    another sync took it over meanwhile. A cancelled sync leaves its claim
    until ``CLAIM_LEASE`` runs out. ``abandoned`` is set when this run used the
    chapter's last attempt: a dead claim found at its last attempt (TAKEN), or a
    failed or unclassifiable one (the outcome as without it).
    """
    start = chapter.start_seconds
    try:
        claim = await ingestion_ledger_repo.claim_chapter(db, video_id, start, now=_now())
    except ChapterAbandonedError:
        return ChapterRun(ChapterOutcome.TAKEN, abandoned=True)
    if claim is None:
        logger.info(
            "Chapter already ingested or claimed by another sync, skipping: video_id=%s chapter_start=%d",
            video_id, start,
        )
        return ChapterRun(ChapterOutcome.TAKEN)
    try:
        outcome = await process(claim)
    except ChapterClaimLostError:
        return ChapterRun(_lost(video_id, start))
    except ClassifierUnavailableError as stopped:
        if stopped.charges_chapter:
            stopped.abandoned_delta += await _fail(db, claim, video_id, start) == OUTCOME_ABANDONED
        else:
            await ingestion_ledger_repo.fail_chapter(db, claim, count_attempt=False)
        stopped.abandoned_delta -= await _refund_rejected(db, stopped)
        raise
    except Exception:
        await _fail(db, claim, video_id, start)
        raise
    abandoned = False
    if outcome is ChapterOutcome.SKIPPED:
        held = await ingestion_ledger_repo.skip_chapter(db, claim)
    elif outcome is ChapterOutcome.UNJUDGED:
        # A passing classifier outage is not the chapter's fault: retry it, however long it lasts.
        held = await ingestion_ledger_repo.fail_chapter(db, claim, count_attempt=False) is not None
    elif outcome in (ChapterOutcome.FAILED, ChapterOutcome.UNCLASSIFIABLE):
        written = await _fail(db, claim, video_id, start)
        held = written is not None
        abandoned = written == OUTCOME_ABANDONED
    else:
        held = True
    return ChapterRun(outcome, abandoned) if held else ChapterRun(_lost(video_id, start))


async def _refund_rejected(db: AsyncSession, stopped: ClassifierUnavailableError) -> int:
    """Hand back the attempts the stop names; how many abandoned chapters that undid.

    A failure here is logged, never replacing the stop (0 then).
    """
    try:
        unabandoned = await ingestion_ledger_repo.refund_attempts(db, stopped.rejected_claims, now=_now())
        logger.info(
            "Handed back the attempt of %d chapters rejected before the sync stopped: chapter_ids=%s",
            len(stopped.rejected_claims), [c.chapter_id for c in stopped.rejected_claims],
        )
        return unabandoned
    except Exception:
        logger.exception(
            "Could not hand back attempts for chapters rejected before the sync stopped: chapter_ids=%s",
            [c.chapter_id for c in stopped.rejected_claims],
        )
        return 0


async def _fail(db: AsyncSession, claim: ChapterClaim, video_id: str, start: int) -> str | None:
    """Count the failed attempt; the outcome written, None when the claim was no longer this sync's."""
    written = await ingestion_ledger_repo.fail_chapter(db, claim)
    if written == OUTCOME_ABANDONED:
        logger.warning(
            "Chapter abandoned after %d failed attempts; the sync will not try it again: "
            "video_id=%s chapter_start=%d",
            claim.attempt, video_id, start,
        )
    return written


def _lost(video_id: str, start: int) -> ChapterOutcome:
    logger.info(
        "Chapter taken over by another sync while this one worked on it: video_id=%s chapter_start=%d",
        video_id, start,
    )
    return ChapterOutcome.TAKEN


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def reset_abandoned_chapters(db: AsyncSession, video_id: str, start_seconds: int | None = None) -> int:
    """Give a video's abandoned chapter (or all of them) a fresh attempt budget; how many were reset."""
    return await ingestion_ledger_repo.reset_abandoned_chapters(
        db, video_id, start_seconds=start_seconds, now=datetime.now(timezone.utc)
    )
