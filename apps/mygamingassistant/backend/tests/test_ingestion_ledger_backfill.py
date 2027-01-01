"""``python -m app.cli backfill-ingestion-ledger``: adopt provably sync-made videos, leave every other alone."""
from __future__ import annotations

import sys
import uuid
from unittest.mock import AsyncMock, patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import cli
from app.core.ingestion_ledger_constants import OUTCOME_LINEUP
from app.models.game.ingestion_chapter import IngestionChapter
from app.models.game.lineup import Lineup
from app.models.game.source import Source
from app.repositories.game import ingestion_ledger_repo
from app.services.ingestion import ingestion_ledger, ingestion_ledger_backfill
from app.services.ingestion.chapter_parser import Chapter
from app.services.ingestion.youtube_fetcher import VideoMeta, YouTubeFetchError

_BACKFILL = "app.services.ingestion.ingestion_ledger_backfill"
_CHAPTERS = [(0, "Mirage A smoke"), (90, "Mirage B flash"), (200, "Mirage mid molotov")]


def _video_id() -> str:
    return f"bfl{uuid.uuid4().hex[:12]}"


def _meta(video_id: str) -> VideoMeta:
    native = [
        {"start_time": start, "end_time": start + 80, "title": title} for start, title in _CHAPTERS
    ]
    return VideoMeta(
        video_id=video_id, title="Mirage lineups", description="", duration=300, published_at=None,
        channel_name="c", url=f"https://youtu.be/{video_id}", chapters=native,
    )


@pytest_asyncio.fixture
async def source(db: AsyncSession) -> Source:
    src = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLbackfill"})
    db.add(src)
    await db.flush()
    return src


async def _lineup(
    db: AsyncSession, video_id: str, start: int | None, *, source: Source | None, stand: str | None = None, aim: str | None = None,
) -> Lineup:
    lineup = Lineup(
        title="x", youtube_video_id=video_id, chapter_start_seconds=start, status="pending_review",
        source_id=None if source is None else source.id,
        stand_screenshot_url=stand or f"pending/{video_id}/{start}-stand.png",
        aim_screenshot_url=aim or f"pending/{video_id}/{start}-aim.png",
    )
    db.add(lineup)
    await db.flush()
    return lineup


async def _ledger(db: AsyncSession, video_id: str) -> tuple[dict[str, bool], dict[int, tuple[str, uuid.UUID | None]]]:
    completion = await ingestion_ledger_repo.video_completion(db, [video_id])
    rows = await db.execute(
        select(IngestionChapter.chapter_start_seconds, IngestionChapter.outcome, IngestionChapter.lineup_id).where(
            IngestionChapter.youtube_video_id == video_id
        )
    )
    return completion, {start: (outcome, lineup_id) for start, outcome, lineup_id in rows.all()}


def _fetch(video_id: str):
    return patch(f"{_BACKFILL}.fetch_video_detail", new=AsyncMock(return_value=_meta(video_id)))


@pytest.mark.asyncio
async def test_a_half_ingested_video_is_adopted_and_the_next_sync_does_only_the_missing_chapters(
    db: AsyncSession, source: Source
) -> None:
    video_id = _video_id()
    first = await _lineup(db, video_id, 0, source=source)
    await _lineup(db, video_id, 90, source=source)

    with _fetch(video_id):
        stats = await ingestion_ledger_backfill.backfill_ledger(db)

    assert (stats.adopted, stats.chapters_adopted, stats.skipped) == ([video_id], 2, {})
    completion, chapters = await _ledger(db, video_id)
    assert completion == {video_id: False}
    assert chapters[0] == (OUTCOME_LINEUP, first.id) and chapters[90][0] == OUTCOME_LINEUP and 200 not in chapters
    # The sync no longer skips the video, and has exactly the missing chapter left.
    assert await ingestion_ledger.videos_to_skip(db, [video_id]) == set()
    todo = await ingestion_ledger.chapters_to_ingest(
        db, video_id, [Chapter(start_seconds=start, end_seconds=start + 80, title=title) for start, title in _CHAPTERS]
    )
    assert [chapter.start_seconds for chapter in todo] == [200]


@pytest.mark.asyncio
async def test_a_dry_run_changes_nothing(db: AsyncSession, source: Source) -> None:
    video_id = _video_id()
    await _lineup(db, video_id, 0, source=source)

    with _fetch(video_id):
        stats = await ingestion_ledger_backfill.backfill_ledger(db, dry_run=True)

    assert stats.adopted == [video_id]
    assert await _ledger(db, video_id) == ({}, {})


@pytest.mark.asyncio
async def test_a_dry_run_never_commits_what_the_caller_had_pending(db: AsyncSession, source: Source) -> None:
    video_id = _video_id()
    await _lineup(db, video_id, 0, source=source)
    pending = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLpending"})
    db.add(pending)
    await db.flush()  # the caller's pending change: written to the transaction, not committed

    with _fetch(video_id):
        await ingestion_ledger_backfill.backfill_ledger(db, dry_run=True)

    still_there = await db.execute(select(Source.id).where(Source.id == pending.id))
    assert still_there.scalar_one_or_none() is None


@pytest.mark.asyncio
async def test_running_it_twice_changes_nothing_the_second_time(db: AsyncSession, source: Source) -> None:
    video_id = _video_id()
    await _lineup(db, video_id, 0, source=source)
    with _fetch(video_id):
        await ingestion_ledger_backfill.backfill_ledger(db)
        again = await ingestion_ledger_backfill.backfill_ledger(db)

    assert again.videos_adopted == 0 and video_id not in again.skipped
    assert len((await _ledger(db, video_id))[1]) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "reason",
    ["a lineup has no chapter start", "no longer at their pending/ keys", "are not chapters of the video today"],
)
async def test_a_video_that_cannot_be_proved_sync_made_is_left_alone(
    reason: str, db: AsyncSession, source: Source
) -> None:
    video_id = _video_id()
    await _lineup(db, video_id, 0, source=source)
    if reason.startswith("a lineup has no"):
        await _lineup(db, video_id, None, source=source)
    elif reason.endswith("pending/ keys"):
        await _lineup(db, video_id, 90, source=source, stand=f"lineups/{video_id}/90-stand.png")
    else:
        await _lineup(db, video_id, 45, source=source)

    with _fetch(video_id):
        stats = await ingestion_ledger_backfill.backfill_ledger(db)

    assert stats.videos_adopted == 0 and reason in stats.skipped[video_id]
    assert await _ledger(db, video_id) == ({}, {})


@pytest.mark.asyncio
async def test_a_hand_made_video_with_no_source_is_not_even_a_candidate(db: AsyncSession) -> None:
    video_id = _video_id()
    await _lineup(db, video_id, 0, source=None)

    with _fetch(video_id) as fetch:
        stats = await ingestion_ledger_backfill.backfill_ledger(db)

    assert video_id not in stats.skipped and stats.videos_adopted == 0
    fetch.assert_not_awaited()


@pytest.mark.asyncio
async def test_a_video_youtube_cannot_describe_is_left_alone_for_the_next_run(db: AsyncSession, source: Source) -> None:
    video_id = _video_id()
    await _lineup(db, video_id, 0, source=source)
    failed = AsyncMock(side_effect=YouTubeFetchError("gone", error_type="ExtractorError", original=RuntimeError()))

    with patch(f"{_BACKFILL}.fetch_video_detail", new=failed):
        stats = await ingestion_ledger_backfill.backfill_ledger(db)

    assert "could not be fetched (ExtractorError)" in stats.skipped[video_id]
    assert await _ledger(db, video_id) == ({}, {})


def test_the_command_runs_with_and_without_the_dry_run_flag(monkeypatch: pytest.MonkeyPatch) -> None:
    ran: list[bool] = []

    async def _run(*, dry_run: bool) -> int:
        ran.append(dry_run)
        return 0

    monkeypatch.setattr(cli, "run_backfill_ingestion_ledger", _run)
    for argv in (["cli", "backfill-ingestion-ledger"], ["cli", "backfill-ingestion-ledger", "--dry-run"]):
        monkeypatch.setattr(sys, "argv", argv)
        with pytest.raises(SystemExit) as stopped:
            cli.main()
        assert stopped.value.code == 0
    assert ran == [False, True]


@pytest.mark.asyncio
async def test_a_source_less_lineup_among_sync_made_ones_keeps_the_whole_video_out(db: AsyncSession, source: Source) -> None:
    """The pack import writes source-less lineups; its chapter would get no ledger row and be ingested again."""
    video_id = _video_id()
    await _lineup(db, video_id, 0, source=source)
    await _lineup(db, video_id, 90, source=None, stand=f"edits/{video_id}/90.png", aim=f"edits/{video_id}/90a.png")

    with _fetch(video_id) as fetch:
        stats = await ingestion_ledger_backfill.backfill_ledger(db)

    assert stats.videos_adopted == 0 and stats.skipped[video_id] == "a lineup is not source-synced"
    fetch.assert_not_awaited()
    assert await _ledger(db, video_id) == ({}, {})


@pytest.mark.asyncio
async def test_a_batch_made_by_hand_with_no_screenshots_is_left_alone(db: AsyncSession) -> None:
    """scripts/ingest_agent.py: a source row for the watch URL, pending_review lineups, no frames."""
    src = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/watch?v=x"})
    db.add(src)
    await db.flush()
    video_id = _video_id()
    for start in (0, 90):
        db.add(Lineup(title="x", youtube_video_id=video_id, chapter_start_seconds=start, status="pending_review", source_id=src.id))
    await db.flush()

    with _fetch(video_id):
        stats = await ingestion_ledger_backfill.backfill_ledger(db)

    assert stats.videos_adopted == 0 and "pending/" in stats.skipped[video_id]
    assert await _ledger(db, video_id) == ({}, {})
