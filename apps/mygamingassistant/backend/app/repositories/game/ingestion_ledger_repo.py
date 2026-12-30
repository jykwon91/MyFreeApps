"""Ingestion ledger repository — ``ingestion_video`` and ``ingestion_chapter``.

Every write commits (rolling back and re-raising on failure), like the rest of
the ingestion path: a sync's progress must survive the sync dying. Claims and
their outcomes are conditional statements on the row's ``claimed_at``, so a
sync whose claim was taken over changes nothing. Claims and lease checks read the
database's clock (``_db_clock``), never a worker's. ``record_lineup`` works in a
SAVEPOINT, so a lost claim or a failed insert expires only the new row, never
the caller's other loaded objects (the source the sync goes on reading).
"""
from __future__ import annotations

import logging
from collections.abc import Collection
from datetime import datetime, timedelta

from sqlalchemy import ColumnElement, DateTime, Result, case, func, select, tuple_, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql import Executable

from app.core.ingestion_ledger_constants import (
    CLAIM_LEASE,
    FINISHED_OUTCOMES,
    MAX_CHAPTER_ATTEMPTS,
    OUTCOME_ABANDONED,
    OUTCOME_CLAIMED,
    OUTCOME_FAILED,
    OUTCOME_LINEUP,
    OUTCOME_SKIPPED,
)
from app.models.game.ingestion_chapter import IngestionChapter
from app.models.game.ingestion_video import IngestionVideo
from app.models.game.lineup import Lineup
from app.repositories.game.lineup.lifecycle import add_lineup
from app.repositories.game.chapter_abandoned_error import ChapterAbandonedError
from app.repositories.game.chapter_claim import ChapterClaim
from app.repositories.game.chapter_claim_lost_error import ChapterClaimLostError
from app.repositories.game.savepoint_commit import committed_savepoint

logger = logging.getLogger(__name__)


async def _commit(db: AsyncSession) -> None:
    try:
        await db.commit()
    except Exception:
        await db.rollback()
        raise


async def _write(db: AsyncSession, stmt: Executable) -> Result:
    """Run one statement and commit; the result is buffered, so it reads after the commit."""
    async with committed_savepoint(db):
        result = await db.execute(stmt)
    return result


async def video_completion(db: AsyncSession, video_ids: Collection[str]) -> dict[str, bool]:
    """For each of the videos that has an ``ingestion_video`` row: whether it is complete."""
    if not video_ids:
        return {}
    rows = await db.execute(
        select(IngestionVideo.youtube_video_id, IngestionVideo.completed_at).where(
            IngestionVideo.youtube_video_id.in_(list(video_ids))
        )
    )
    return {video_id: completed_at is not None for video_id, completed_at in rows.all()}


async def start_video(db: AsyncSession, video_id: str) -> None:
    """Add the video's row unless one exists (another source may have started it)."""
    stmt = (
        insert(IngestionVideo)
        .values(youtube_video_id=video_id)
        .on_conflict_do_nothing(index_elements=["youtube_video_id"])
    )
    await _write(db, stmt)


async def complete_video(db: AsyncSession, video_id: str, *, now: datetime) -> None:
    """Mark the video complete (a no-op when it already is, or when a chapter of it is unfinished).

    The unfinished-chapter check is in the same statement, so a reset that commits between a caller's
    read of the chapters and this write is never undone.
    """
    unfinished = (
        select(IngestionChapter.id)
        .where(IngestionChapter.youtube_video_id == video_id, IngestionChapter.outcome.not_in(FINISHED_OUTCOMES))
        .exists()
    )
    stmt = (
        update(IngestionVideo)
        .where(IngestionVideo.youtube_video_id == video_id, IngestionVideo.completed_at.is_(None), ~unfinished)
        .values(completed_at=now, updated_at=now)
    )
    await _write(db, stmt)


async def finished_chapter_starts(db: AsyncSession, video_id: str) -> set[int]:
    """Start seconds of the video's chapters that are done (lineup, skipped or abandoned)."""
    rows = await db.execute(
        select(IngestionChapter.chapter_start_seconds).where(
            IngestionChapter.youtube_video_id == video_id,
            IngestionChapter.outcome.in_(FINISHED_OUTCOMES),
        )
    )
    return set(rows.scalars().all())


async def unavailable_chapter_starts(db: AsyncSession, video_id: str) -> set[int]:
    """Start seconds of the chapters that are done or that a live sync holds right now."""
    rows = await db.execute(
        select(IngestionChapter.chapter_start_seconds).where(
            IngestionChapter.youtube_video_id == video_id,
            IngestionChapter.outcome.in_(FINISHED_OUTCOMES) | _live_claim(),
        )
    )
    return set(rows.scalars().all())


def _db_clock() -> ColumnElement[datetime]:
    """The database server's current time, read when the statement runs.

    Claims are written and judged on this one clock, never a worker's: a worker
    whose clock runs fast would hold a claim it renewed into the future (no one
    could take over its dead sync), and one running slow would take a live
    sync's claim. ``clock_timestamp()``, not ``now()``: ``now()`` is the start of
    the transaction, which a long-lived session reads long before it writes.
    """
    return func.clock_timestamp(type_=DateTime(timezone=True))


def _live_claim() -> ColumnElement[bool]:
    return (IngestionChapter.outcome == OUTCOME_CLAIMED) & (IngestionChapter.claimed_at >= _db_clock() - CLAIM_LEASE)


async def claim_chapter(db: AsyncSession, video_id: str, start_seconds: int) -> ChapterClaim | None:
    """Claim the chapter for this sync; None when it is done or another live sync holds it.

    ``ON CONFLICT DO UPDATE ... WHERE`` claims again a chapter whose last
    attempt failed, or takes over a claim older than ``CLAIM_LEASE`` (its sync
    died); either way the attempt is counted. A dead claim that was the
    chapter's last attempt (a chapter that kills its sync every time) is
    abandoned instead (the write committed), and ``ChapterAbandonedError`` raised.
    A concurrent claim waits on the other transaction's row and then re-checks it,
    so exactly one sync wins.
    """
    dead_last_attempt = (
        (IngestionChapter.outcome == OUTCOME_CLAIMED) & (IngestionChapter.attempt_count >= MAX_CHAPTER_ATTEMPTS)
    )
    excluded = insert(IngestionChapter).excluded
    stmt = (
        insert(IngestionChapter)
        .values(
            youtube_video_id=video_id,
            chapter_start_seconds=start_seconds,
            outcome=OUTCOME_CLAIMED,
            attempt_count=1,
            claimed_at=_db_clock(),
            created_at=_db_clock(),
            updated_at=_db_clock(),
        )
        .on_conflict_do_update(
            constraint="uq_ingestionchapter_video_start",
            set_={
                "outcome": case((dead_last_attempt, OUTCOME_ABANDONED), else_=OUTCOME_CLAIMED),
                "attempt_count": case(
                    (dead_last_attempt, IngestionChapter.attempt_count), else_=IngestionChapter.attempt_count + 1
                ),
                "claimed_at": excluded.claimed_at,
                "updated_at": excluded.updated_at,
            },
            where=(IngestionChapter.outcome == OUTCOME_FAILED)
            | ((IngestionChapter.outcome == OUTCOME_CLAIMED) & (IngestionChapter.claimed_at < _db_clock() - CLAIM_LEASE)),
        )
        .returning(
            IngestionChapter.id, IngestionChapter.claimed_at, IngestionChapter.attempt_count, IngestionChapter.outcome
        )
    )
    row = (await _write(db, stmt)).one_or_none()
    if row is None:
        return None
    if row.outcome == OUTCOME_ABANDONED:
        logger.warning(
            "Chapter abandoned: its last %d attempts each ended with the sync dying: video_id=%s chapter_start=%d",
            row.attempt_count, video_id, start_seconds,
        )
        raise ChapterAbandonedError(f"chapter {video_id}@{start_seconds} was abandoned")
    return ChapterClaim(chapter_id=row.id, claimed_at=row.claimed_at, attempt=row.attempt_count)


def _held(claim: ChapterClaim) -> ColumnElement[bool]:
    return (
        (IngestionChapter.id == claim.chapter_id)
        & (IngestionChapter.outcome == OUTCOME_CLAIMED)
        & (IngestionChapter.claimed_at == claim.claimed_at)
    )


async def renew_claim(db: AsyncSession, claim: ChapterClaim) -> None:
    """Restart the claim's lease, so no sync can take it over for another ``CLAIM_LEASE``.

    Moves ``claim.claimed_at`` to the new token. Raises ``ChapterClaimLostError``
    when another sync already took it over.
    """
    stmt = (
        update(IngestionChapter)
        .where(_held(claim))
        .values(claimed_at=_db_clock(), updated_at=_db_clock())
        .returning(IngestionChapter.claimed_at)
    )
    claimed_at = (await _write(db, stmt)).scalar_one_or_none()
    if claimed_at is None:
        raise ChapterClaimLostError(f"chapter {claim.chapter_id} was claimed by another sync")
    claim.claimed_at = claimed_at


async def record_lineup(db: AsyncSession, claim: ChapterClaim, fields: dict[str, object]) -> Lineup:
    """Insert the chapter's lineup and finish the claim in one transaction.

    Raises ``ChapterClaimLostError`` (nothing written) when the claim was taken
    over, so a chapter never gets a lineup from two syncs.
    """
    try:
        async with db.begin_nested():
            lineup = await add_lineup(db, fields)
            finished = await db.execute(
                update(IngestionChapter)
                .where(_held(claim))
                .values(outcome=OUTCOME_LINEUP, lineup_id=lineup.id)
                .returning(IngestionChapter.id)
            )
            if finished.scalar_one_or_none() is None:
                raise ChapterClaimLostError(f"chapter {claim.chapter_id} was claimed by another sync")
    except Exception:
        # The SAVEPOINT rolled back the insert; end the (read-only) transaction around it.
        await _commit(db)
        raise
    await _commit(db)
    return lineup


async def skip_chapter(db: AsyncSession, claim: ChapterClaim) -> bool:
    """Finish the claim with no lineup (judged not a lineup); False when it was no longer this sync's."""
    stmt = update(IngestionChapter).where(_held(claim)).values(outcome=OUTCOME_SKIPPED).returning(IngestionChapter.id)
    return (await _write(db, stmt)).scalar_one_or_none() is not None


async def fail_chapter(db: AsyncSession, claim: ChapterClaim, *, count_attempt: bool = True) -> str | None:
    """End a failed attempt: ``failed`` for a retry, or ``abandoned`` at the last attempt.

    ``count_attempt=False`` (the classifier call failed: an outage, not the
    chapter's fault) hands the claim's attempt back and never abandons, so an
    outage of any length can't drop a chapter. The outcome written, or None
    when the claim was no longer this sync's.
    """
    if count_attempt:
        values = {
            "outcome": case(
                (IngestionChapter.attempt_count >= MAX_CHAPTER_ATTEMPTS, OUTCOME_ABANDONED),
                else_=OUTCOME_FAILED,
            )
        }
    else:
        values = {"outcome": OUTCOME_FAILED, "attempt_count": IngestionChapter.attempt_count - 1}
    stmt = update(IngestionChapter).where(_held(claim)).values(**values).returning(IngestionChapter.outcome)
    return (await _write(db, stmt)).scalar_one_or_none()


async def refund_attempts(db: AsyncSession, claims: Collection[ChapterClaim], *, now: datetime) -> int:
    """Hand back the attempt each of ``claims`` was charged, for chapters that are failed or abandoned.

    For chapters a sync charged an attempt before it found the fault was not theirs. A chapter
    that fault abandoned goes back to ``failed``, and its video is reopened (``completed_at``
    cleared: a video with a failed chapter is not complete). Only a row still at the attempt
    number the claim was given is touched: the fence is the attempt number, not who owns the
    claim. A chapter another sync has claimed or failed since has moved on and is left alone; one
    whose claim was taken over and then handed back by an outage is back at that number and can
    be refunded to N-1, which is harmless. Both writes commit together.
    Returns how many of them were abandoned and are failed again.
    """
    if not claims:
        return 0
    keys = tuple_(IngestionChapter.id, IngestionChapter.attempt_count).in_(
        [(claim.chapter_id, claim.attempt) for claim in claims]
    )
    async with committed_savepoint(db):
        refunded = (
            await db.execute(
                update(IngestionChapter)
                .where(
                    keys,
                    IngestionChapter.outcome.in_((OUTCOME_FAILED, OUTCOME_ABANDONED)),
                    IngestionChapter.attempt_count > 0,
                )
                .values(outcome=OUTCOME_FAILED, attempt_count=IngestionChapter.attempt_count - 1, updated_at=now)
                .returning(IngestionChapter.youtube_video_id, IngestionChapter.attempt_count)
            )
        ).all()
        if refunded:
            await db.execute(
                update(IngestionVideo)
                .where(IngestionVideo.youtube_video_id.in_({video_id for video_id, _ in refunded}))
                .values(completed_at=None, updated_at=now)
            )
    # Only an abandoned chapter has used every attempt: its refunded count is now one short of the limit.
    return sum(1 for _, attempts in refunded if attempts == MAX_CHAPTER_ATTEMPTS - 1)


async def idle_abandoned_chapters(db: AsyncSession, *, idle_for: timedelta) -> list[tuple[str, int]]:
    """(video id, chapter start) of the abandoned chapters nothing has touched for ``idle_for``.

    Left out: a chapter some lineup row names (its objects are in use), however it came about.
    Judged on the database clock. The rows come back locked (``FOR UPDATE``) until the caller's
    transaction ends: a reset or a claim of one of them waits, so it can't re-ingest the chapter
    between this read and the caller's delete.
    """
    has_lineup = (
        select(Lineup.id)
        .where(
            Lineup.youtube_video_id == IngestionChapter.youtube_video_id,
            Lineup.chapter_start_seconds == IngestionChapter.chapter_start_seconds,
        )
        .exists()
    )
    rows = await db.execute(
        select(IngestionChapter.youtube_video_id, IngestionChapter.chapter_start_seconds)
        .where(
            IngestionChapter.outcome == OUTCOME_ABANDONED,
            IngestionChapter.updated_at < _db_clock() - idle_for,
            ~has_lineup,
        )
        .order_by(IngestionChapter.youtube_video_id, IngestionChapter.chapter_start_seconds)
        .with_for_update(of=IngestionChapter)
    )
    return [(video_id, start) for video_id, start in rows.all()]


async def reset_abandoned_chapters(
    db: AsyncSession, video_id: str, *, start_seconds: int | None, now: datetime
) -> int:
    """Hand abandoned chapters of a video back to the next sync, with a fresh attempt budget.

    ``start_seconds`` picks one chapter; None resets all of the video's abandoned
    ones. When any was reset the video is reopened (``completed_at`` cleared), or
    no sync would look at it. Both writes commit together. The number of chapters reset.
    """
    chapters = update(IngestionChapter).where(
        IngestionChapter.youtube_video_id == video_id, IngestionChapter.outcome == OUTCOME_ABANDONED
    )
    if start_seconds is not None:
        chapters = chapters.where(IngestionChapter.chapter_start_seconds == start_seconds)
    async with committed_savepoint(db):
        reset = (
            await db.execute(
                chapters.values(outcome=OUTCOME_FAILED, attempt_count=0, updated_at=now).returning(IngestionChapter.id)
            )
        ).all()
        if reset:
            await db.execute(
                update(IngestionVideo)
                .where(IngestionVideo.youtube_video_id == video_id)
                .values(completed_at=None, updated_at=now)
            )
    return len(reset)
