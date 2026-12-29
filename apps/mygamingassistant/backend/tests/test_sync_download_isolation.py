"""Every sync run downloads into a directory of its own, so a zombie run cannot delete a newer run's file."""
from __future__ import annotations

import asyncio
import uuid
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.game.source import Source
from app.services.game.sync_job_superseded import SyncJobSuperseded
from app.services.ingestion import ingestion_orchestrator
from app.services.ingestion.sync_stats import SyncStats
from app.services.ingestion.youtube_fetcher import VideoMeta

_ORCH = "app.services.ingestion.ingestion_orchestrator"


def _meta(video_id: str) -> VideoMeta:
    native = [{"start_time": s, "end_time": s + 80, "title": t} for s, t in [(0, "Mirage A smoke"), (90, "Mirage B flash")]]
    return VideoMeta(
        video_id=video_id, title="Mirage lineups", description="", duration=300, published_at=None,
        channel_name="c", url=f"https://youtu.be/{video_id}", chapters=native,
    )


async def test_a_cancelled_run_finishing_late_leaves_the_new_runs_download_alone(
    db: AsyncSession, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    src = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLiso"})
    db.add(src)
    await db.flush()
    monkeypatch.setattr(settings, "ingestion_download_dir", str(tmp_path))
    monkeypatch.setattr(settings, "enable_classifier", False)
    video_id = f"iso{uuid.uuid4().hex[:8]}"
    gate_a, b_in_chapter, a_finished = asyncio.Event(), asyncio.Event(), asyncio.Event()
    downloads: list[Path] = []
    b_file_existed: list[bool] = []

    async def _download(vid: str, download_dir: Path) -> Path:
        downloads.append(download_dir)
        if len(downloads) == 1:  # run A: a slow download
            await gate_a.wait()
        download_dir.mkdir(parents=True, exist_ok=True)
        path = download_dir / f"{vid}.mp4"
        path.write_bytes(b"mp4")
        return path

    async def _extract(video_meta, chapter, video_path, source):
        if len(downloads) == 2 and video_path.parent == downloads[1]:  # run B's chapter
            b_in_chapter.set()
            await a_finished.wait()
            b_file_existed.append(video_path.exists())
        return None

    async def _a_progress(stats: SyncStats) -> None:
        if gate_a.is_set():  # the cancel is found at the first progress point after the slow download
            raise SyncJobSuperseded("cancelled")

    with patch(f"{_ORCH}.list_videos", new=AsyncMock(return_value=[_meta(video_id)])), \
         patch(f"{_ORCH}.fetch_video_detail", new=AsyncMock(side_effect=_meta)), \
         patch(f"{_ORCH}.download_video", side_effect=_download), \
         patch(f"{_ORCH}._extract_chapter_frames", side_effect=_extract):
        run_a = asyncio.create_task(ingestion_orchestrator.sync_source(src.id, db, on_progress=_a_progress))
        while not downloads:
            await asyncio.sleep(0)
        run_b = asyncio.create_task(ingestion_orchestrator.sync_source(src.id, db))
        await b_in_chapter.wait()
        gate_a.set()
        with pytest.raises(SyncJobSuperseded):
            await run_a
        a_finished.set()
        await run_b

    assert downloads[0] != downloads[1] and downloads[0].parent == downloads[1].parent == tmp_path
    assert b_file_existed and all(b_file_existed), "the cancelled run deleted the new run's download"
    assert list(tmp_path.iterdir()) == [], "a run leaves its directory behind"
