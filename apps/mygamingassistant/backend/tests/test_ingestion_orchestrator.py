"""Integration tests for ingestion_orchestrator.sync_source.

All external dependencies (yt-dlp, ffmpeg, MinIO) are mocked.
Tests verify that Lineup rows are created with the correct shape.
"""
from __future__ import annotations

import logging
import uuid
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.game.game import Game
from app.models.game.map import Map
from app.models.game.source import Source
from app.models.game.lineup import Lineup
from app.services.ingestion.chapter_outcome import ChapterOutcome
from app.services.ingestion.youtube_fetcher import VideoMeta


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture
def classifier_configured(monkeypatch: pytest.MonkeyPatch) -> None:
    """The sync's classifier preflight passes whatever the machine's environment holds."""
    monkeypatch.setattr(settings, "enable_classifier", True)
    monkeypatch.setattr(settings, "anthropic_api_key", "sk-test")


@pytest_asyncio.fixture
async def source(db: AsyncSession) -> Source:
    src = Source(
        id=uuid.uuid4(),
        kind="youtube_playlist",
        config_json={"url": "https://www.youtube.com/playlist?list=PLtest"},
    )
    db.add(src)
    await db.flush()
    return src


FAKE_VIDEO = VideoMeta(
    video_id="vid001",
    title="Valorant smokes",
    description="",
    duration=300,
    published_at="20260101",
    channel_name="TestCreator",
    url="https://www.youtube.com/watch?v=vid001",
    chapters=[
        {"start_time": 0, "end_time": 90, "title": "A-site from CT"},
        {"start_time": 90, "end_time": 200, "title": "B-site default"},
    ],
)

# A video whose chapter list mixes real lineups with structural chapters
# (intro/outro) and a too-short chapter — exercises filter_lineup_chapters
# wiring + the frame-offset heuristic.
FILTERED_VIDEO = VideoMeta(
    video_id="vid002",
    title="Mirage lineups",
    description="",
    duration=400,
    published_at="20260101",
    channel_name="TestCreator",
    url="https://www.youtube.com/watch?v=vid002",
    chapters=[
        {"start_time": 0, "end_time": 20, "title": "Intro"},            # structural
        {"start_time": 20, "end_time": 200, "title": "A ramp smoke"},   # real → kept
        {"start_time": 200, "end_time": 210, "title": "B short smoke"}, # 10s → too short
        {"start_time": 210, "end_time": 400, "title": "Outro"},         # structural
    ],
)

_FAKE_PNG = b"\x89PNG\r\n\x1a\n"


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

class TestSyncSource:
    @pytest.mark.asyncio
    async def test_list_failure_sets_a_short_failure_reason(
        self, db: AsyncSession, source: Source, classifier_configured: None
    ):
        """The reason names yt-dlp's error type only, never its message (an upstream body)."""
        from app.services.ingestion import ingestion_orchestrator
        from app.services.ingestion.youtube_fetcher import YouTubeFetchError

        upstream = "ERROR: [youtube:tab] PLtest: secret-looking upstream body https://x/y?token=abc"
        with patch(
            "app.services.ingestion.ingestion_orchestrator.list_videos",
            new_callable=AsyncMock,
            side_effect=YouTubeFetchError(upstream, error_type="DownloadError", original=RuntimeError()),
        ):
            stats = await ingestion_orchestrator.sync_source(source.id, db)

        assert stats.failure_reason == "Could not list the source's videos (DownloadError)."
        assert stats.failure_code == "list_failed"
        assert stats.error_count == 1

    @pytest.mark.asyncio
    async def test_every_new_video_failing_to_fetch_fails_the_sync(
        self, db: AsyncSession, source: Source, classifier_configured: None
    ):
        from app.core.source_sync_job_constants import ERROR_CODE_ALL_VIDEOS_FAILED
        from app.services.ingestion import ingestion_orchestrator
        from app.services.ingestion.youtube_fetcher import YouTubeFetchError

        with (
            patch(
                "app.services.ingestion.ingestion_orchestrator.list_videos",
                new_callable=AsyncMock,
                return_value=[FAKE_VIDEO, FILTERED_VIDEO],
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.fetch_video_detail",
                new_callable=AsyncMock,
                side_effect=YouTubeFetchError("x", error_type="ExtractorError", original=RuntimeError()),
            ),
        ):
            stats = await ingestion_orchestrator.sync_source(source.id, db)

        assert (stats.video_count, stats.error_count) == (0, 2)
        assert stats.failure_code == ERROR_CODE_ALL_VIDEOS_FAILED
        assert stats.failure_reason == "None of the 2 new videos could be processed; see the logs."
        # The run's counts are kept, but a failed run is not a recent sync.
        assert source.config_json["last_sync_stats"]["error_count"] == 2
        assert source.last_synced_at is None

    @pytest.mark.asyncio
    async def test_every_chapter_failing_fails_the_sync(self, db: AsyncSession, source: Source, tmp_path: Path):
        """Storage or ffmpeg broken: the videos download but no lineup is saved. Not a quiet success."""
        from app.core.source_sync_job_constants import ERROR_CODE_ALL_VIDEOS_FAILED
        from app.services.ingestion import ingestion_orchestrator

        second = VideoMeta(**{**FAKE_VIDEO.__dict__, "video_id": "vid009"})
        by_id = {m.video_id: m for m in (FAKE_VIDEO, second)}
        video_path = tmp_path / "v.mp4"

        async def _detail(video_id: str) -> VideoMeta:
            return by_id[video_id]

        async def _download(video_id: str, download_dir: Path) -> Path:
            video_path.write_bytes(b"fake video")
            return video_path

        with (
            patch(
                "app.services.ingestion.ingestion_orchestrator.list_videos",
                new_callable=AsyncMock,
                return_value=[FAKE_VIDEO, second],
            ),
            patch("app.services.ingestion.ingestion_orchestrator.fetch_video_detail", side_effect=_detail),
            patch("app.services.ingestion.ingestion_orchestrator.download_video", side_effect=_download),
            patch(
                "app.services.ingestion.ingestion_orchestrator._process_chapter",
                new_callable=AsyncMock,
                return_value=ChapterOutcome.FAILED,
            ),
            patch.object(ingestion_orchestrator, "settings") as mock_settings,
        ):
            mock_settings.ingestion_download_dir = str(tmp_path)
            mock_settings.enable_classifier = False
            stats = await ingestion_orchestrator.sync_source(source.id, db)

        assert (stats.video_count, stats.chapter_count, stats.error_count) == (0, 0, 4)
        assert stats.failure_code == ERROR_CODE_ALL_VIDEOS_FAILED

    @pytest.mark.asyncio
    async def test_chapterless_videos_and_one_failed_download_is_not_a_failure(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        """A video with no lineup chapters was handled, not failed: one bad download among them is no failure."""
        from app.services.ingestion import ingestion_orchestrator
        from app.services.ingestion.youtube_fetcher import VideoDownloadError

        chapterless = [
            VideoMeta(
                video_id=f"plain{i:06d}", title="Vlog", description="", duration=300,
                published_at=None, channel_name=None, url="", chapters=[],
            )
            for i in range(2)
        ]
        by_id = {m.video_id: m for m in [*chapterless, FAKE_VIDEO]}

        async def _detail(video_id: str) -> VideoMeta:
            return by_id[video_id]

        with (
            patch(
                "app.services.ingestion.ingestion_orchestrator.list_videos",
                new_callable=AsyncMock,
                return_value=[*chapterless, FAKE_VIDEO],
            ),
            patch("app.services.ingestion.ingestion_orchestrator.fetch_video_detail", side_effect=_detail),
            patch(
                "app.services.ingestion.ingestion_orchestrator.download_video",
                new_callable=AsyncMock,
                side_effect=VideoDownloadError(
                    "x", video_id="vid001", error_type="DownloadError", original=RuntimeError()
                ),
            ),
            patch.object(ingestion_orchestrator, "settings") as mock_settings,
        ):
            mock_settings.ingestion_download_dir = str(tmp_path)
            mock_settings.enable_classifier = False
            stats = await ingestion_orchestrator.sync_source(source.id, db)

        assert (stats.video_count, stats.error_count) == (0, 1)
        assert stats.failure_code is None and stats.failure_reason is None
        assert source.last_synced_at is not None

    @pytest.mark.asyncio
    async def test_only_a_private_entry_is_skipped_not_failed(self, db: AsyncSession, source: Source):
        from app.services.ingestion import ingestion_orchestrator

        private = VideoMeta(
            video_id="ETbOX50t0kw", title="[Private video]", description="", duration=0,
            published_at=None, channel_name=None, url="", unavailable=True,
        )
        with (
            patch(
                "app.services.ingestion.ingestion_orchestrator.list_videos",
                new_callable=AsyncMock,
                return_value=[private],
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.fetch_video_detail",
                new_callable=AsyncMock,
            ) as detail,
            patch.object(ingestion_orchestrator, "settings") as mock_settings,
        ):
            mock_settings.enable_classifier = False
            stats = await ingestion_orchestrator.sync_source(source.id, db)

        detail.assert_not_awaited()
        assert (stats.video_count, stats.error_count, stats.skipped_count) == (0, 0, 1)
        assert stats.failure_code is None and stats.failure_reason is None
        assert source.config_json["last_sync_stats"]["skipped_count"] == 1

    @pytest.mark.asyncio
    async def test_missing_source_sets_a_failure_reason(self, db: AsyncSession):
        from app.core.source_sync_job_constants import SOURCE_GONE_ERROR
        from app.services.ingestion import ingestion_orchestrator

        stats = await ingestion_orchestrator.sync_source(uuid.uuid4(), db)
        assert stats.failure_reason == SOURCE_GONE_ERROR
        assert stats.failure_code == "source_deleted"

    @pytest.mark.asyncio
    async def test_creates_lineup_rows_for_chapters(
        self,
        db: AsyncSession,
        source: Source,
        tmp_path: Path,
    ):
        from app.services.ingestion import ingestion_orchestrator
        from sqlalchemy import select

        fake_video_path = tmp_path / "vid001.mp4"
        fake_video_path.write_bytes(b"fake video")

        with (
            patch(
                "app.services.ingestion.ingestion_orchestrator.list_videos",
                new_callable=AsyncMock,
                return_value=[FAKE_VIDEO],
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.fetch_video_detail",
                new_callable=AsyncMock,
                return_value=FAKE_VIDEO,
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.download_video",
                new_callable=AsyncMock,
                return_value=fake_video_path,
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.extract_frames",
                new_callable=AsyncMock,
                return_value=[_FAKE_PNG] * 5,
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.get_storage",
            ) as mock_storage_factory,
            patch.object(
                ingestion_orchestrator,
                "settings",
            ) as mock_settings,
        ):
            mock_settings.ingestion_download_dir = str(tmp_path)
            # Classifier disabled → Strategy A keeps the chapter and uses the
            # first/last grid frame as stand/aim (no is_lineup gate, no
            # suggestions). Isolates the fetch→parse→create plumbing.
            mock_settings.enable_classifier = False
            mock_storage = MagicMock()
            mock_storage.bucket = "mygamingassistant-screenshots"
            mock_storage._client = MagicMock()
            mock_storage_factory.return_value = mock_storage

            progress: list[tuple[int, int, int]] = []

            async def _on_progress(st) -> None:
                progress.append((st.video_count, st.chapter_count, st.error_count))

            stats = await ingestion_orchestrator.sync_source(
                source.id, db, on_progress=_on_progress
            )

        assert stats.video_count == 1
        assert stats.chapter_count == 2
        assert stats.error_count == 0
        assert stats.failure_reason is None
        # After listing, the download, each chapter and the video: a long sync keeps showing it's alive.
        assert progress == [(0, 0, 0), (0, 0, 0), (0, 1, 0), (0, 2, 0), (1, 2, 0)]

        result = await db.execute(
            select(Lineup).where(Lineup.youtube_video_id == "vid001")
        )
        lineups = result.scalars().all()
        assert len(lineups) == 2

        # All lineups should be pending_review with correct metadata.
        for lineup in lineups:
            assert lineup.status == "pending_review"
            assert lineup.youtube_video_id == "vid001"
            assert lineup.source_id == source.id
            assert lineup.attribution_author == "TestCreator"
            # Classification fields null until classifier runs (PR 5).
            assert lineup.target_zone_id is None
            assert lineup.stand_zone_id is None
            assert lineup.utility_type_id is None
            assert lineup.side is None

    @pytest.mark.asyncio
    async def test_structural_chapters_filtered_and_grid_sampled(
        self,
        db: AsyncSession,
        source: Source,
        tmp_path: Path,
    ):
        """Intro/Outro/short chapters are dropped before extraction; the
        surviving lineup is grid-sampled (Strategy A) — N evenly-spaced
        frames strictly inside the chapter, never at the boundary (the
        deterministic black/transition frame).
        """
        from app.services.ingestion import ingestion_orchestrator
        from app.services.ingestion.ingestion_orchestrator import (
            _GRID_FRAME_COUNT,
        )
        from sqlalchemy import select

        fake_video_path = tmp_path / "vid002.mp4"
        fake_video_path.write_bytes(b"fake video")

        with (
            patch(
                "app.services.ingestion.ingestion_orchestrator.list_videos",
                new_callable=AsyncMock,
                return_value=[FILTERED_VIDEO],
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.fetch_video_detail",
                new_callable=AsyncMock,
                return_value=FILTERED_VIDEO,
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.download_video",
                new_callable=AsyncMock,
                return_value=fake_video_path,
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.extract_frames",
                new_callable=AsyncMock,
                return_value=[_FAKE_PNG] * _GRID_FRAME_COUNT,
            ) as mock_extract,
            patch(
                "app.services.ingestion.ingestion_orchestrator.get_storage",
            ) as mock_storage_factory,
            patch.object(
                ingestion_orchestrator,
                "settings",
            ) as mock_settings,
        ):
            mock_settings.ingestion_download_dir = str(tmp_path)
            mock_settings.enable_classifier = False  # isolate filtering/offset
            mock_storage = MagicMock()
            mock_storage.bucket = "mygamingassistant-screenshots"
            mock_storage._client = MagicMock()
            mock_storage_factory.return_value = mock_storage

            stats = await ingestion_orchestrator.sync_source(source.id, db)

        # Only "A ramp smoke" survives (Intro/Outro denylisted, "B short
        # smoke" is 10s < 15s minimum).
        assert stats.chapter_count == 1
        assert stats.video_count == 1

        result = await db.execute(
            select(Lineup).where(Lineup.youtube_video_id == "vid002")
        )
        lineups = result.scalars().all()
        assert len(lineups) == 1
        assert lineups[0].title == "A ramp smoke"
        assert lineups[0].chapter_start_seconds == 20  # keyed by chapter start

        # extract_frames called exactly once (one surviving chapter), with a
        # grid of _GRID_FRAME_COUNT evenly-spaced timestamps strictly inside
        # the chapter (20, 200) — never the exact boundary.
        assert mock_extract.await_count == 1
        _video_arg, timestamps = mock_extract.await_args.args
        assert len(timestamps) == _GRID_FRAME_COUNT
        assert all(20.0 < t < 200.0 for t in timestamps)
        assert 20.0 not in timestamps  # never the chapter start boundary
        assert 200.0 not in timestamps  # never the chapter end boundary
        assert timestamps == sorted(timestamps)  # chapter start→end order

    @pytest.mark.asyncio
    async def test_dedup_skips_existing_video(
        self,
        db: AsyncSession,
        source: Source,
        tmp_path: Path,
    ):
        """Videos already in the lineup table should not be re-processed."""
        from app.services.ingestion import ingestion_orchestrator

        # Pre-insert a lineup with the same video_id.
        existing = Lineup(
            youtube_video_id="vid001",
            title="Already processed",
            source_id=source.id,
            status="pending_review",
            game_id=None,
            map_id=None,
        )
        db.add(existing)
        await db.flush()

        with (
            patch(
                "app.services.ingestion.ingestion_orchestrator.list_videos",
                new_callable=AsyncMock,
                return_value=[FAKE_VIDEO],
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.fetch_video_detail",
                new_callable=AsyncMock,
                return_value=FAKE_VIDEO,
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.download_video",
                new_callable=AsyncMock,
            ) as mock_download,
            patch.object(
                ingestion_orchestrator,
                "settings",
            ) as mock_settings,
        ):
            mock_settings.ingestion_download_dir = str(tmp_path)
            stats = await ingestion_orchestrator.sync_source(source.id, db)

        # Download should not have been called for the duplicate video.
        mock_download.assert_not_called()
        assert stats.video_count == 0
        # An up-to-date playlist is a successful sync, not "no video got through".
        assert stats.failure_code is None and stats.failure_reason is None

    @pytest.mark.asyncio
    async def test_chapter_error_is_skipped_not_fatal(
        self,
        db: AsyncSession,
        source: Source,
        tmp_path: Path,
    ):
        """A frame extraction failure on one chapter should not abort the whole sync."""
        from app.services.ingestion import ingestion_orchestrator
        from app.services.ingestion.frame_extractor import FrameExtractionError

        fake_video_path = tmp_path / "vid001.mp4"
        fake_video_path.write_bytes(b"fake")

        # First chapter fails, second succeeds (grid of N frames).
        frame_results = iter([
            FrameExtractionError(
                "ffmpeg failed", timestamp=0.0, returncode=1, stderr="error"
            ),
            [_FAKE_PNG] * 5,
        ])

        async def _mock_extract(video_path, timestamps):
            val = next(frame_results)
            if isinstance(val, FrameExtractionError):
                raise val
            return list(val)

        with (
            patch(
                "app.services.ingestion.ingestion_orchestrator.list_videos",
                new_callable=AsyncMock,
                return_value=[FAKE_VIDEO],
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.fetch_video_detail",
                new_callable=AsyncMock,
                return_value=FAKE_VIDEO,
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.download_video",
                new_callable=AsyncMock,
                return_value=fake_video_path,
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.extract_frames",
                side_effect=_mock_extract,
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.get_storage",
            ) as mock_storage_factory,
            patch.object(
                ingestion_orchestrator,
                "settings",
            ) as mock_settings,
        ):
            mock_settings.ingestion_download_dir = str(tmp_path)
            # Classifier disabled so the surviving chapter is kept via the
            # first/last grid frame — isolates the frame-error skip behaviour.
            mock_settings.enable_classifier = False
            mock_storage = MagicMock()
            mock_storage.bucket = "mygamingassistant-screenshots"
            mock_storage._client = MagicMock()
            mock_storage_factory.return_value = mock_storage

            stats = await ingestion_orchestrator.sync_source(source.id, db)

        # One chapter errored; the other succeeded.
        assert stats.chapter_count == 1
        assert stats.error_count == 1
        assert stats.video_count == 1


_HINT_SUFFIX = uuid.uuid4().hex[:8]


@pytest_asyncio.fixture
async def hinted_game(db: AsyncSession) -> Game:
    game = Game(
        slug=f"hint-game-{_HINT_SUFFIX}", name="g", side_a_label="T", side_b_label="CT"
    )
    db.add(game)
    await db.flush()
    db.add(Map(game_id=game.id, slug=f"hint-map-{_HINT_SUFFIX}", name="m"))
    await db.flush()
    return game


async def _hinted_source(db: AsyncSession, **hints: str) -> Source:
    src = Source(
        id=uuid.uuid4(),
        kind="youtube_playlist",
        config_json={"url": "https://www.youtube.com/playlist?list=PLtest", **hints},
    )
    db.add(src)
    await db.flush()
    return src


class TestSyncSourceHints:
    @pytest.mark.asyncio
    async def test_valid_hints_sync_unchanged(
        self, db: AsyncSession, hinted_game: Game, tmp_path: Path
    ):
        """Characterisation: a source whose hints resolve syncs exactly as before."""
        from app.services.ingestion import ingestion_orchestrator

        src = await _hinted_source(db, map_hint=f"hint-map-{_HINT_SUFFIX}")
        video_path = tmp_path / "vid001.mp4"
        video_path.write_bytes(b"fake video")

        with (
            patch(
                "app.services.ingestion.ingestion_orchestrator.list_videos",
                new_callable=AsyncMock,
                return_value=[FAKE_VIDEO],
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.fetch_video_detail",
                new_callable=AsyncMock,
                return_value=FAKE_VIDEO,
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.download_video",
                new_callable=AsyncMock,
                return_value=video_path,
            ) as download,
            patch(
                "app.services.ingestion.ingestion_orchestrator.extract_frames",
                new_callable=AsyncMock,
                return_value=[_FAKE_PNG] * 5,
            ),
            patch("app.services.ingestion.ingestion_orchestrator.get_storage"),
            patch.object(ingestion_orchestrator, "settings") as mock_settings,
        ):
            mock_settings.ingestion_download_dir = str(tmp_path)
            mock_settings.enable_classifier = False
            stats = await ingestion_orchestrator.sync_source(src.id, db)

        assert (stats.video_count, stats.chapter_count, stats.error_count) == (1, 2, 0)
        assert download.await_count == 1
        last = src.config_json["last_sync_stats"]
        assert (last["video_count"], last["chapter_count"], last["error_count"]) == (1, 2, 0)
        assert "errors" not in last

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        ("hints", "code"),
        [
            ({"map_hint": "no-such-map"}, "reference_scope_error:map_hint"),
            ({"game_hint": "no-such-game"}, "reference_scope_error:game_hint"),
            ({"agent_hint": "no-such-agent"}, "reference_scope_error:agent_hint"),
        ],
    )
    async def test_bad_hint_fails_the_sync_before_any_download(
        self, db: AsyncSession, hinted_game: Game, caplog, hints: dict, code: str
    ):
        from app.services.ingestion import ingestion_orchestrator

        src = await _hinted_source(db, **hints)

        with (
            patch(
                "app.services.ingestion.ingestion_orchestrator.list_videos",
                new_callable=AsyncMock,
            ) as list_videos,
            patch(
                "app.services.ingestion.ingestion_orchestrator.download_video",
                new_callable=AsyncMock,
            ) as download,
            patch.object(ingestion_orchestrator, "settings") as mock_settings,
            caplog.at_level(logging.ERROR),
        ):
            mock_settings.enable_classifier = True
            stats = await ingestion_orchestrator.sync_source(src.id, db)

        download.assert_not_called()
        list_videos.assert_not_called()
        assert (stats.video_count, stats.chapter_count, stats.error_count) == (0, 0, 1)
        assert len(stats.errors) == 1 and stats.errors[0].startswith(code)
        # The sync job's failure reason names the code.
        assert stats.failure_reason is not None and code in stats.failure_reason
        assert stats.failure_code == "scope_invalid"
        assert src.last_synced_at is None

        errors = [r for r in caplog.records if r.levelno >= logging.ERROR]
        assert len(errors) == 1
        assert str(src.id) in errors[0].getMessage() and code in errors[0].getMessage()

        # Visible on the source: the Sources page already shows last_sync_stats.error_count.
        last = src.config_json["last_sync_stats"]
        assert last["error_count"] == 1 and last["errors"] == stats.errors

    @pytest.mark.asyncio
    async def test_bad_hint_with_the_classifier_off_syncs_normally(
        self, db: AsyncSession, hinted_game: Game, tmp_path: Path
    ):
        """Hints are only read when the classifier runs, so they are not validated otherwise."""
        from app.services.ingestion import ingestion_orchestrator

        src = await _hinted_source(db, map_hint="no-such-map")
        video_path = tmp_path / "vid001.mp4"
        video_path.write_bytes(b"fake video")

        with (
            patch(
                "app.services.ingestion.ingestion_orchestrator.list_videos",
                new_callable=AsyncMock,
                return_value=[FAKE_VIDEO],
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.fetch_video_detail",
                new_callable=AsyncMock,
                return_value=FAKE_VIDEO,
            ),
            patch(
                "app.services.ingestion.ingestion_orchestrator.download_video",
                new_callable=AsyncMock,
                return_value=video_path,
            ) as download,
            patch(
                "app.services.ingestion.ingestion_orchestrator.extract_frames",
                new_callable=AsyncMock,
                return_value=[_FAKE_PNG] * 5,
            ),
            patch("app.services.ingestion.ingestion_orchestrator.get_storage"),
            patch.object(ingestion_orchestrator, "settings") as mock_settings,
        ):
            mock_settings.ingestion_download_dir = str(tmp_path)
            mock_settings.enable_classifier = False
            stats = await ingestion_orchestrator.sync_source(src.id, db)

        assert (stats.video_count, stats.chapter_count, stats.error_count) == (1, 2, 0)
        assert download.await_count == 1
        assert "errors" not in src.config_json["last_sync_stats"]
