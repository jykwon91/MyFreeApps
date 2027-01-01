"""A repeated 4xx never livelocks a playlist, through ``sync_source`` on real Postgres.

Whether the chapters or the provider are at fault can't be told inside one sync, so a stop charges the
chapter that tripped it and refunds the others of the run. Every stopped sync then adds an attempt nobody
refunds, and any mix of bad and good videos converges: every bad chapter abandoned, every good one
ingested. The accepted cost: each stopped sync charges one chapter one attempt, so at most one chapter per
source per stopped sync, and only one that has then used all its attempts, is abandoned
(``reset_abandoned_chapters`` undoes it); a long run of bad chapters holds good videos back by about
``MAX_CHAPTER_ATTEMPTS`` syncs per bad chapter.
"""
from __future__ import annotations

import itertools
import uuid
from contextlib import ExitStack
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ingestion_ledger_constants import (
    FINISHED_OUTCOMES,
    MAX_CHAPTER_ATTEMPTS,
    OUTCOME_ABANDONED,
    OUTCOME_FAILED,
)
from app.models.game.ingestion_chapter import IngestionChapter
from app.models.game.source import Source
from app.repositories.game import ingestion_ledger_repo
from app.services.classification.classification_result import ClassificationResult
from app.services.ingestion import ingestion_orchestrator
from app.services.ingestion.youtube_fetcher import VideoMeta

from test_classifier_rejection_streak import _judged, _rejected
from test_ingestion_ledger import _frames, _ledger, _video_id

_ORCH = "app.services.ingestion.ingestion_orchestrator"
_BAD = "Bad"


@pytest_asyncio.fixture
async def source(db: AsyncSession) -> Source:
    src = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLlive"})
    db.add(src)
    await db.flush()
    return src


async def _sync(db: AsyncSession, source: Source, tmp_path: Path, videos: dict[str, VideoMeta], *, rejected_prefix: str):
    """One ``sync_source`` run over ``videos`` (in order); chapters titled ``rejected_prefix...`` draw the 4xx."""

    async def _download(video_id: str, download_dir: Path) -> Path:
        path = tmp_path / f"{uuid.uuid4().hex}.mp4"
        path.write_bytes(b"video")
        return path

    async def _answer(db: AsyncSession, *, frames: list[bytes], chapter_title: str, **kwargs: object) -> ClassificationResult:
        return _rejected() if chapter_title.startswith(rejected_prefix) else _judged()

    with ExitStack() as stack:
        stack.enter_context(patch(f"{_ORCH}.list_videos", new_callable=AsyncMock, return_value=list(videos.values())))
        stack.enter_context(patch(f"{_ORCH}.fetch_video_detail", new_callable=AsyncMock, side_effect=lambda vid: videos[vid]))
        stack.enter_context(patch(f"{_ORCH}.download_video", side_effect=_download))
        stack.enter_context(patch(f"{_ORCH}.extract_frames", side_effect=_frames))
        storage = MagicMock()
        storage.bucket = "b"
        stack.enter_context(patch(f"{_ORCH}.get_storage", return_value=storage))
        settings = stack.enter_context(patch.object(ingestion_orchestrator, "settings"))
        settings.ingestion_download_dir = str(tmp_path)
        settings.enable_classifier = True
        settings.anthropic_api_key = "sk-test"
        stack.enter_context(patch(f"{_ORCH}.classify_frames_for_lineup_decision", new_callable=AsyncMock, side_effect=_answer))
        return await ingestion_orchestrator.sync_source(source.id, db)


async def _chapters(db: AsyncSession, video_id: str) -> list[tuple[int, str, int]]:
    rows = await db.execute(
        select(IngestionChapter.chapter_start_seconds, IngestionChapter.outcome, IngestionChapter.attempt_count)
        .where(IngestionChapter.youtube_video_id == video_id)
    )
    return sorted(tuple(row) for row in rows.all())


def _layout_video(video_id: str, layout: str) -> VideoMeta:
    """One chapter per character of ``layout``: B is rejected by the classifier, G is judged."""
    return VideoMeta(
        video_id=video_id, title="Lineups", description="", duration=90 * len(layout) + 60, published_at="20260101",
        channel_name="TestCreator", url=f"https://www.youtube.com/watch?v={video_id}",
        chapters=[
            {"start_time": i * 90, "end_time": i * 90 + 80, "title": f"{'Bad' if c == 'B' else 'Good'} smoke lineup {i}"}
            for i, c in enumerate(layout)
        ],
    )


async def _converge(
    db: AsyncSession, source: Source, tmp_path: Path, videos: dict[str, VideoMeta], max_syncs: int
) -> int:
    """Sync until every chapter of every video is finished; the number of syncs it took."""
    expected = sum(len(video.chapters) for video in videos.values())
    for n in range(1, max_syncs + 1):
        await _sync(db, source, tmp_path, videos, rejected_prefix=_BAD)
        rows = (
            await db.execute(
                select(IngestionChapter.outcome, IngestionChapter.attempt_count).where(
                    IngestionChapter.youtube_video_id.in_(videos)
                )
            )
        ).all()
        assert all(0 <= attempts <= MAX_CHAPTER_ATTEMPTS for _, attempts in rows)
        if len(rows) == expected and all(outcome in FINISHED_OUTCOMES for outcome, _ in rows):
            return n
    raise AssertionError(f"not finished after {max_syncs} syncs")


async def _assert_settled(db: AsyncSession, source: Source, tmp_path: Path, videos: dict[str, VideoMeta]) -> None:
    """Every bad chapter is abandoned, every good one is done, and the next sync is clean."""
    for video_id, video in videos.items():
        rows = {start: outcome for start, outcome, _ in await _chapters(db, video_id)}
        for chapter in video.chapters:
            bad = chapter["title"].startswith(_BAD)
            assert (rows[chapter["start_time"]] == OUTCOME_ABANDONED) is bad
    assert (await _sync(db, source, tmp_path, videos, rejected_prefix=_BAD)).failure_code is None


@pytest.mark.asyncio
async def test_the_chapter_that_trips_the_stop_is_charged_and_the_others_of_the_run_are_not(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    first, second = _video_id(), _video_id()
    videos = {first: _layout_video(first, "BB"), second: _layout_video(second, "BB")}

    stats = await _sync(db, source, tmp_path, videos, rejected_prefix=_BAD)

    assert stats.failure_code == "classifier_unavailable"
    assert await _chapters(db, first) == [(0, OUTCOME_FAILED, 0), (90, OUTCOME_FAILED, 0)]
    assert await _chapters(db, second) == [(0, OUTCOME_FAILED, 1)]


@pytest.mark.asyncio
async def test_a_provider_wide_rejection_abandons_one_chapter_per_three_stopped_syncs(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    first, second = _video_id(), _video_id()
    videos = {first: _layout_video(first, "BB"), second: _layout_video(second, "BB")}

    for _ in range(MAX_CHAPTER_ATTEMPTS):
        assert (await _sync(db, source, tmp_path, videos, rejected_prefix=_BAD)).failure_code == "classifier_unavailable"

    assert await _chapters(db, first) == [(0, OUTCOME_FAILED, 0), (90, OUTCOME_FAILED, 0)]
    assert await _chapters(db, second) == [(0, OUTCOME_ABANDONED, MAX_CHAPTER_ATTEMPTS)]


@pytest.mark.asyncio
async def test_one_bad_video_is_abandoned_and_the_good_video_behind_it_is_ingested(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    bad, good = _video_id(), _video_id()
    videos = {bad: _layout_video(bad, "BBB"), good: _layout_video(good, "G")}

    await _converge(db, source, tmp_path, videos, 10)

    assert await _chapters(db, bad) == [(start, OUTCOME_ABANDONED, MAX_CHAPTER_ATTEMPTS) for start in (0, 90, 180)]
    assert (await _ledger(db, good))[0] is True


@pytest.mark.asyncio
async def test_a_good_video_added_behind_sparse_bad_chapters_is_still_ingested(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """One bad chapter in each of three videos; once the good ones finish the bad ones line up in a run."""
    ids = [_video_id() for _ in range(4)]
    videos = {vid: _layout_video(vid, "GBG") for vid in ids[:3]}
    await _sync(db, source, tmp_path, videos, rejected_prefix=_BAD)
    videos[ids[3]] = _layout_video(ids[3], "GG")

    await _converge(db, source, tmp_path, videos, 15)

    assert (await _ledger(db, ids[3]))[0] is True
    await _assert_settled(db, source, tmp_path, videos)


_STRADDLES = ["GBB|BG|G", "GGB|BBG|G", "BBBBB|BG|G", "B|B|B|G", "BB|BB"]


@pytest.mark.asyncio
@pytest.mark.parametrize("layouts", _STRADDLES)
async def test_a_run_straddling_videos_converges(
    db: AsyncSession, source: Source, tmp_path: Path, layouts: str
) -> None:
    ids = [_video_id() for _ in layouts.split("|")]
    videos = {vid: _layout_video(vid, layout) for vid, layout in zip(ids, layouts.split("|"))}

    await _converge(db, source, tmp_path, videos, 25)

    await _assert_settled(db, source, tmp_path, videos)


def _every_layout(videos: int, chapters: int) -> list[tuple[str, ...]]:
    shapes = ["".join(shape) for shape in itertools.product("BG", repeat=chapters)]
    return list(itertools.product(shapes, repeat=videos))


# Every bad/good layout of 3 videos x 2 chapters and of 2 videos x 3 chapters (128 runs, a few seconds).
_EVERY_LAYOUT = _every_layout(3, 2) + _every_layout(2, 3)


@pytest.mark.asyncio
@pytest.mark.parametrize("layouts", _EVERY_LAYOUT, ids=["|".join(layouts) for layouts in _EVERY_LAYOUT])
async def test_every_small_layout_converges(
    db: AsyncSession, source: Source, tmp_path: Path, layouts: tuple[str, ...]
) -> None:
    ids = [_video_id() for _ in layouts]
    videos = {vid: _layout_video(vid, layout) for vid, layout in zip(ids, layouts)}

    await _converge(db, source, tmp_path, videos, 25)

    await _assert_settled(db, source, tmp_path, videos)


@pytest.mark.asyncio
async def test_a_failed_refund_does_not_replace_the_stop(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    first, second = _video_id(), _video_id()
    videos = {first: _layout_video(first, "BB"), second: _layout_video(second, "BB")}

    with patch.object(
        ingestion_ledger_repo, "refund_attempts", new_callable=AsyncMock, side_effect=RuntimeError("db down")
    ):
        stats = await _sync(db, source, tmp_path, videos, rejected_prefix=_BAD)

    assert stats.failure_code == "classifier_unavailable"
    assert "invalid_request_error" in stats.failure_reason
    assert stats.abandoned_count == 0  # the failed refund leaves nothing abandoned or un-abandoned: no delta


@pytest.mark.asyncio
async def test_the_stop_that_abandons_the_chapter_it_charged_reports_it(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    first, second = _video_id(), _video_id()
    videos = {first: _layout_video(first, "BB"), second: _layout_video(second, "BB")}
    counted = []
    for _ in range(MAX_CHAPTER_ATTEMPTS):
        stats = await _sync(db, source, tmp_path, videos, rejected_prefix=_BAD)
        counted.append((stats.failure_code, stats.abandoned_count))

    assert await _chapters(db, second) == [(0, OUTCOME_ABANDONED, MAX_CHAPTER_ATTEMPTS)]
    assert counted == [("classifier_unavailable", 0)] * (MAX_CHAPTER_ATTEMPTS - 1) + [("classifier_unavailable", 1)]
    assert source.config_json["last_sync_stats"]["abandoned_count"] == 1


@pytest.mark.asyncio
async def test_a_chapter_the_stop_refunds_back_from_abandoned_is_not_reported(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """Chapter 0 is rejected on its last attempt and abandoned; the stop then refunds it, so nothing is abandoned."""
    video_id = _video_id()
    await ingestion_ledger_repo.start_video(db, video_id)
    db.add(IngestionChapter(
        youtube_video_id=video_id, chapter_start_seconds=0, outcome=OUTCOME_FAILED,
        attempt_count=MAX_CHAPTER_ATTEMPTS - 1, claimed_at=datetime.now(timezone.utc),
    ))
    await db.flush()

    stats = await _sync(db, source, tmp_path, {video_id: _layout_video(video_id, "BBB")}, rejected_prefix=_BAD)

    assert stats.failure_code == "classifier_unavailable"
    rows = await _chapters(db, video_id)
    assert all(outcome != OUTCOME_ABANDONED for _, outcome, _ in rows)
    assert rows[0] == (0, OUTCOME_FAILED, MAX_CHAPTER_ATTEMPTS - 1)
    assert stats.abandoned_count == 0
    assert source.config_json["last_sync_stats"]["abandoned_count"] == 0
