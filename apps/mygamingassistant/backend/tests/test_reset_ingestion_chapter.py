"""``python -m app.cli reset-ingestion-chapter``: an abandoned chapter gets a fresh attempt budget."""
from __future__ import annotations

import sys
import uuid
from datetime import datetime, timezone

import pytest
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app import cli
from app.cli import reset_ingestion_chapter
from app.core.ingestion_ledger_constants import (
    OUTCOME_ABANDONED,
    OUTCOME_CLAIMED,
    OUTCOME_FAILED,
    OUTCOME_LINEUP,
    OUTCOME_SKIPPED,
)
from app.models.game.ingestion_chapter import IngestionChapter
from app.models.game.ingestion_video import IngestionVideo
from app.repositories.game import ingestion_ledger_repo
from app.services.ingestion import ingestion_ledger

_NOW = datetime(2026, 1, 1, tzinfo=timezone.utc)


def _video_id() -> str:
    return f"rst{uuid.uuid4().hex[:12]}"


async def _seed(db: AsyncSession, video_id: str, chapters: dict[int, str], *, complete: bool) -> None:
    db.add(IngestionVideo(youtube_video_id=video_id, completed_at=_NOW if complete else None))
    await db.flush()
    for start, outcome in chapters.items():
        db.add(
            IngestionChapter(
                youtube_video_id=video_id,
                chapter_start_seconds=start,
                outcome=outcome,
                attempt_count=3 if outcome == OUTCOME_ABANDONED else 1,
                claimed_at=_NOW,
            )
        )
    await db.flush()


async def _state(db: AsyncSession, video_id: str) -> tuple[bool, dict[int, tuple[str, int]]]:
    db.expire_all()
    done = (await ingestion_ledger_repo.video_completion(db, [video_id]))[video_id]
    rows = await db.execute(
        select(
            IngestionChapter.chapter_start_seconds, IngestionChapter.outcome, IngestionChapter.attempt_count
        ).where(IngestionChapter.youtube_video_id == video_id)
    )
    return done, {start: (outcome, attempts) for start, outcome, attempts in rows.all()}


@pytest.mark.asyncio
async def test_one_abandoned_chapter_is_reset_and_the_video_reopened(db: AsyncSession) -> None:
    video_id = _video_id()
    await _seed(db, video_id, {0: OUTCOME_LINEUP, 90: OUTCOME_ABANDONED, 200: OUTCOME_ABANDONED}, complete=True)

    reset = await ingestion_ledger.reset_abandoned_chapters(db, video_id, 90)

    assert reset == 1
    assert await _state(db, video_id) == (
        False,
        {0: (OUTCOME_LINEUP, 1), 90: (OUTCOME_FAILED, 0), 200: (OUTCOME_ABANDONED, 3)},
    )


@pytest.mark.asyncio
async def test_with_no_start_every_abandoned_chapter_is_reset_and_nothing_else_touched(db: AsyncSession) -> None:
    video_id = _video_id()
    await _seed(
        db, video_id, {0: OUTCOME_SKIPPED, 90: OUTCOME_ABANDONED, 200: OUTCOME_ABANDONED, 300: OUTCOME_CLAIMED}, complete=True
    )

    assert await ingestion_ledger.reset_abandoned_chapters(db, video_id) == 2
    assert await _state(db, video_id) == (
        False,
        {0: (OUTCOME_SKIPPED, 1), 90: (OUTCOME_FAILED, 0), 200: (OUTCOME_FAILED, 0), 300: (OUTCOME_CLAIMED, 1)},
    )


@pytest.mark.asyncio
async def test_nothing_abandoned_changes_nothing_and_leaves_a_complete_video_complete(db: AsyncSession) -> None:
    video_id = _video_id()
    await _seed(db, video_id, {0: OUTCOME_LINEUP}, complete=True)

    assert await ingestion_ledger.reset_abandoned_chapters(db, video_id, 0) == 0
    assert await _state(db, video_id) == (True, {0: (OUTCOME_LINEUP, 1)})


@pytest.mark.asyncio
async def test_a_reset_chapter_is_claimed_again_with_its_first_attempt(db: AsyncSession) -> None:
    video_id = _video_id()
    await _seed(db, video_id, {90: OUTCOME_ABANDONED}, complete=False)
    await ingestion_ledger.reset_abandoned_chapters(db, video_id, 90)

    claim = await ingestion_ledger_repo.claim_chapter(db, video_id, 90, now=_NOW)

    assert claim is not None and claim.attempt == 1


@pytest.mark.parametrize(
    ("argv", "expected"),
    [
        (["abc"], ("abc", None)),
        (["abc", "90"], ("abc", 90)),
    ],
)
def test_the_command_passes_the_video_and_optional_start(
    monkeypatch: pytest.MonkeyPatch, argv: list[str], expected: tuple[str, int | None]
) -> None:
    seen: list[tuple[str, int | None]] = []

    async def fake(video_id: str, start_seconds: int | None) -> int:
        seen.append((video_id, start_seconds))
        return 0

    monkeypatch.setattr(cli, "run_reset_ingestion_chapter", fake)
    monkeypatch.setattr(sys, "argv", ["app.cli", "reset-ingestion-chapter", *argv])

    with pytest.raises(SystemExit) as exit_info:
        cli.main()

    assert exit_info.value.code == 0 and seen == [expected]


@pytest.mark.parametrize("argv", [[], ["abc", "ninety"], ["abc", "90", "extra"], ["abc", "\u00b2"], ["abc", "\u0663"]])
def test_a_malformed_command_is_refused(monkeypatch: pytest.MonkeyPatch, argv: list[str]) -> None:
    monkeypatch.setattr(sys, "argv", ["app.cli", "reset-ingestion-chapter", *argv])

    with pytest.raises(SystemExit) as exit_info:
        cli.main()

    assert exit_info.value.code == 1


@pytest.mark.asyncio
async def test_a_video_with_an_unfinished_chapter_is_not_completed(db: AsyncSession) -> None:
    """The write itself refuses, so a reset that lands after a caller read the chapters as done is not undone."""
    video_id = _video_id()
    await _seed(db, video_id, {0: OUTCOME_LINEUP, 90: OUTCOME_FAILED}, complete=False)

    await ingestion_ledger_repo.complete_video(db, video_id, now=_NOW)
    assert (await _state(db, video_id))[0] is False

    await db.execute(
        IngestionChapter.__table__.update()
        .where(IngestionChapter.youtube_video_id == video_id)
        .values(outcome=OUTCOME_SKIPPED)
    )
    await ingestion_ledger_repo.complete_video(db, video_id, now=_NOW)
    assert (await _state(db, video_id))[0] is True


@pytest.mark.asyncio
async def test_the_command_commits_so_a_second_run_finds_nothing_to_reset(
    db_engine: AsyncEngine, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Real sessions on real connections: the per-test SAVEPOINT session cannot tell a flush from a commit."""
    sessions = async_sessionmaker(db_engine, expire_on_commit=False)
    video_id = _video_id()
    async with sessions.begin() as seed:
        await _seed(seed, video_id, {90: OUTCOME_ABANDONED}, complete=True)
    monkeypatch.setattr(reset_ingestion_chapter, "AsyncSessionLocal", sessions)
    try:
        first = await reset_ingestion_chapter.run_reset_ingestion_chapter(video_id, None)
        second = await reset_ingestion_chapter.run_reset_ingestion_chapter(video_id, None)
        async with sessions() as check:
            state = await _state(check, video_id)
    finally:
        async with sessions.begin() as cleanup:
            await cleanup.execute(delete(IngestionVideo).where(IngestionVideo.youtube_video_id == video_id))

    assert (first, second) == (0, 1)
    assert state == (False, {90: (OUTCOME_FAILED, 0)})
