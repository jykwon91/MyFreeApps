"""A repeated 4xx stops the sync without starving the playlist behind it, through ``sync_source``.

A rejection run across several videos is the provider's or the request's fault: no chapter pays an
attempt for it. A run confined to one video is that video's own: its chapters keep their attempts
and are abandoned at the last, so the videos behind it are ingested. Real Postgres.
"""
from __future__ import annotations

import uuid
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ingestion_ledger_constants import (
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


def _video(video_id: str, prefix: str, chapters: int) -> VideoMeta:
    return VideoMeta(
        video_id=video_id, title="Lineups", description="", duration=600, published_at="20260101",
        channel_name="TestCreator", url=f"https://www.youtube.com/watch?v={video_id}",
        chapters=[
            {"start_time": i * 90, "end_time": i * 90 + 80, "title": f"{prefix} smoke lineup {i}"}
            for i in range(chapters)
        ],
    )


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


@pytest.mark.asyncio
async def test_a_provider_wide_rejection_costs_no_chapter_an_attempt_however_long_it_lasts(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    first, second = _video_id(), _video_id()
    videos = {first: _video(first, _BAD, 2), second: _video(second, _BAD, 2)}

    for _ in range(MAX_CHAPTER_ATTEMPTS + 2):
        stats = await _sync(db, source, tmp_path, videos, rejected_prefix=_BAD)
        assert stats.failure_code == "classifier_unavailable"

    assert await _chapters(db, first) == [(0, OUTCOME_FAILED, 0), (90, OUTCOME_FAILED, 0)]
    assert await _chapters(db, second) == [(0, OUTCOME_FAILED, 0)]


@pytest.mark.asyncio
async def test_one_bad_video_is_abandoned_and_the_good_video_behind_it_is_ingested(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    bad, good = _video_id(), _video_id()
    videos = {bad: _video(bad, _BAD, 3), good: _video(good, "Good", 1)}

    codes = [
        (await _sync(db, source, tmp_path, videos, rejected_prefix=_BAD)).failure_code
        for _ in range(MAX_CHAPTER_ATTEMPTS)
    ]
    assert codes == ["classifier_unavailable"] * MAX_CHAPTER_ATTEMPTS
    assert await _chapters(db, bad) == [(start, OUTCOME_ABANDONED, MAX_CHAPTER_ATTEMPTS) for start in (0, 90, 180)]
    assert (await _ledger(db, good))[0] is False

    after = await _sync(db, source, tmp_path, videos, rejected_prefix=_BAD)

    assert after.failure_code is None
    assert (await _ledger(db, good))[0] is True


@pytest.mark.asyncio
async def test_a_failed_refund_does_not_replace_the_stop(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    first, second = _video_id(), _video_id()
    videos = {first: _video(first, _BAD, 2), second: _video(second, _BAD, 2)}

    with patch.object(
        ingestion_ledger_repo, "refund_attempts", new_callable=AsyncMock, side_effect=RuntimeError("db down")
    ):
        stats = await _sync(db, source, tmp_path, videos, rejected_prefix=_BAD)

    assert stats.failure_code == "classifier_unavailable"
    assert "invalid_request_error" in stats.failure_reason
