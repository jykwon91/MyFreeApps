"""Characterisation of what one accepted chapter does after classification.

Pins the order of the best-effort post-processors, the arguments each one gets,
that one failing never stops the next (and is logged with the lineup id), and
what is uploaded and persisted. ``test_ingestion_with_classifier`` covers the
classify/skip branches; this file covers the rest of ``_process_chapter``.
"""
from __future__ import annotations

import contextlib
import logging
import uuid
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.game import Game
from app.models.game.lineup import Lineup
from app.models.game.map import Map
from app.models.game.source import Source
from app.models.game.utility_type import UtilityType
from app.services.classification.classification_result import ClassificationResult
from app.services.ingestion import ingestion_orchestrator
from app.services.ingestion.clip_generation_result import ClipGenerationResult
from app.services.ingestion.landing_clip_generation_result import (
    LandingClipGenerationResult,
)
from app.services.ingestion.micro_clip_generator import MicroClipGenerationResult
from app.services.ingestion.poster_generator import PosterGenerationResult
from app.services.ingestion.technique_extractor import TechniqueGenerationResult
from app.services.ingestion.youtube_fetcher import VideoMeta

VIDEO = VideoMeta(
    video_id="vid_pipe_001",
    title="Pipeline test",
    description="",
    duration=120,
    published_at="20260512",
    channel_name="TestCreator",
    url="https://www.youtube.com/watch?v=vid_pipe_001",
    chapters=[{"start_time": 0, "end_time": 60, "title": "B-site smoke"}],
)

_FRAMES = [bytes([i]) for i in range(5)]
_GAME_ID = uuid.uuid4()
_MAP_ID = uuid.uuid4()
_UTILITY_ID = uuid.uuid4()

# Where the generators are looked up (patched there, not where they are defined).
_MEDIA = "app.services.ingestion.chapter_post_processors"
_GENERATORS = {
    "clip": "generate_clip_for_lineup",
    "landing": "generate_landing_clip_for_lineup",
    "micro": "generate_micro_clips_for_lineup",
    "poster": "generate_posters_for_lineup",
    "technique": "extract_technique_for_lineup",
}


@pytest_asyncio.fixture
async def source(db: AsyncSession) -> Source:
    src = Source(
        kind="youtube_channel",
        config_json={"url": "https://www.youtube.com/@TestCreator"},
    )
    db.add(src)
    await db.flush()
    return src


@pytest_asyncio.fixture(autouse=True)
async def _seed_targets(db: AsyncSession) -> None:
    game = Game(
        id=_GAME_ID, slug="pipe-game", name="Pipe Game",
        side_a_label="T", side_b_label="CT",
    )
    db.add(game)
    await db.flush()
    db.add(Map(id=_MAP_ID, game_id=game.id, slug="pipe-map", name="Pipe Map"))
    db.add(UtilityType(id=_UTILITY_ID, game_id=game.id, slug="pipe-smoke", name="Smoke"))
    await db.flush()


def _lineup_verdict(**overrides) -> ClassificationResult:
    fields = dict(
        success=True, is_lineup=True, best_stand_index=2, best_aim_index=4,
        suggested_game_id=_GAME_ID, suggested_map_id=_MAP_ID,
        suggested_side="side_a", suggested_utility_type_id=_UTILITY_ID,
        confidence=0.85, reasoning="Clear smoke throw", error_codes=[],
    )
    fields.update(overrides)
    return ClassificationResult(**fields)


def _generated_clip() -> ClipGenerationResult:
    return ClipGenerationResult(
        status="generated", clip_key="pending/vid_pipe_001/0-clip.mp4",
        release_ts=12.5, result_ts=19.0, confidence=0.9,
    )


def _generator_mocks(clip: ClipGenerationResult | None = None) -> dict[str, AsyncMock]:
    return {
        "clip": AsyncMock(
            return_value=clip or ClipGenerationResult(status="skipped", skip_reason="t")
        ),
        "landing": AsyncMock(
            return_value=LandingClipGenerationResult(status="skipped", skip_reason="t")
        ),
        "micro": AsyncMock(
            return_value=MicroClipGenerationResult(
                stand_status="skipped", aim_status="skipped",
            )
        ),
        "poster": AsyncMock(
            return_value=PosterGenerationResult(
                stand_status="skipped", landing_status="skipped",
            )
        ),
        "technique": AsyncMock(
            return_value=TechniqueGenerationResult(status="skipped", skip_reason="t")
        ),
    }


@contextlib.contextmanager
def _ingest_env(tmp_path: Path, *, verdict: ClassificationResult, generators):
    """Patch the I/O edges; yield (settings, storage client) for assertions."""
    video_path = tmp_path / "vid_pipe_001.mp4"
    video_path.write_bytes(b"fake")
    with contextlib.ExitStack() as stack:
        for target, value in (
            ("list_videos", [VIDEO]),
            ("fetch_video_detail", VIDEO),
            ("download_video", video_path),
            ("extract_frames", _FRAMES),
        ):
            stack.enter_context(
                patch(
                    f"app.services.ingestion.ingestion_orchestrator.{target}",
                    new_callable=AsyncMock, return_value=value,
                )
            )
        storage = MagicMock()
        storage.bucket = "test-bucket"
        storage._client = MagicMock()
        stack.enter_context(
            patch(
                "app.services.ingestion.ingestion_orchestrator.get_storage",
                return_value=storage,
            )
        )
        stack.enter_context(
            patch(
                "app.services.ingestion.ingestion_orchestrator."
                "classify_frames_for_lineup_decision",
                new=AsyncMock(return_value=verdict),
            )
        )
        for key, name in _GENERATORS.items():
            stack.enter_context(patch(f"{_MEDIA}.{name}", new=generators[key]))
        settings = stack.enter_context(
            patch.object(ingestion_orchestrator, "settings")
        )
        settings.ingestion_download_dir = str(tmp_path)
        settings.enable_classifier = True
        yield storage._client


async def _sync(db: AsyncSession, source: Source):
    return await ingestion_orchestrator.sync_source(source.id, db)


async def _only_lineup(db: AsyncSession) -> Lineup:
    rows = (
        await db.execute(select(Lineup).where(Lineup.youtube_video_id == VIDEO.video_id))
    ).scalars().all()
    assert len(rows) == 1
    return rows[0]


class TestPostProcessorOrderAndArguments:
    @pytest.mark.asyncio
    async def test_runs_every_generator_in_order_for_the_committed_lineup(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        mocks = _generator_mocks()
        calls: list[str] = []
        for key, mock in mocks.items():
            mock.side_effect = (
                lambda *a, _k=key, _r=mock.return_value, **kw: calls.append(_k) or _r
            )
        with _ingest_env(tmp_path, verdict=_lineup_verdict(), generators=mocks):
            await _sync(db, source)

        # Landing only runs after a generated clip; here the clip is skipped.
        assert calls == ["clip", "micro", "poster", "technique"]
        lineup = await _only_lineup(db)
        for key in ("clip", "micro", "poster", "technique"):
            assert mocks[key].call_args.args[0] is db
            assert mocks[key].call_args.args[1].id == lineup.id

    @pytest.mark.asyncio
    async def test_generated_clip_feeds_landing_and_micro(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        mocks = _generator_mocks(clip=_generated_clip())
        calls: list[str] = []
        for key, mock in mocks.items():
            mock.side_effect = (
                lambda *a, _k=key, _r=mock.return_value, **kw: calls.append(_k) or _r
            )
        with _ingest_env(tmp_path, verdict=_lineup_verdict(), generators=mocks):
            await _sync(db, source)

        assert calls == ["clip", "landing", "micro", "poster", "technique"]
        landing = mocks["landing"].call_args.kwargs
        assert landing["precomputed_result_ts"] == 19.0
        assert landing["precomputed_confidence"] == 0.9
        assert (landing["chapter_start"], landing["chapter_end"]) == (0.0, 60.0)
        assert mocks["micro"].call_args.kwargs["precomputed_release_ts"] == 12.5

    @pytest.mark.asyncio
    async def test_micro_gets_no_release_ts_without_a_generated_clip(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        mocks = _generator_mocks()
        with _ingest_env(tmp_path, verdict=_lineup_verdict(), generators=mocks):
            await _sync(db, source)

        mocks["landing"].assert_not_awaited()
        assert mocks["micro"].call_args.kwargs["precomputed_release_ts"] is None

    @pytest.mark.asyncio
    async def test_technique_gets_game_slug_only_when_classifier_confident(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        confident = _generator_mocks()
        with _ingest_env(tmp_path, verdict=_lineup_verdict(), generators=confident):
            await _sync(db, source)
        assert confident["technique"].call_args.kwargs["game_slug"] == "pipe-game"
        assert confident["technique"].call_args.kwargs["video_path"].name == (
            "vid_pipe_001.mp4"
        )

    @pytest.mark.asyncio
    async def test_technique_gets_no_game_slug_when_confidence_low(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        unsure = _generator_mocks()
        with _ingest_env(
            tmp_path, verdict=_lineup_verdict(confidence=0.5), generators=unsure
        ):
            await _sync(db, source)
        assert unsure["technique"].call_args.kwargs["game_slug"] is None
        assert unsure["clip"].call_args.kwargs["utility_hint"] is None

    @pytest.mark.asyncio
    async def test_confident_verdict_passes_both_slug_hints(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        mocks = _generator_mocks()
        with _ingest_env(tmp_path, verdict=_lineup_verdict(), generators=mocks):
            await _sync(db, source)
        assert mocks["clip"].call_args.kwargs["utility_hint"] == "pipe-smoke"
        assert mocks["technique"].call_args.kwargs["game_slug"] == "pipe-game"

    @pytest.mark.asyncio
    async def test_confidence_at_the_gate_is_not_confident_enough_for_either_hint(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        # The gate is strictly greater than 0.6: a verdict at exactly 0.6 passes none.
        mocks = _generator_mocks()
        with _ingest_env(
            tmp_path, verdict=_lineup_verdict(confidence=0.6), generators=mocks
        ):
            await _sync(db, source)
        assert mocks["clip"].call_args.kwargs["utility_hint"] is None
        assert mocks["technique"].call_args.kwargs["game_slug"] is None

    @pytest.mark.asyncio
    async def test_verdict_without_ids_passes_no_hints(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        mocks = _generator_mocks()
        with _ingest_env(
            tmp_path,
            verdict=_lineup_verdict(suggested_game_id=None, suggested_utility_type_id=None),
            generators=mocks,
        ):
            await _sync(db, source)
        assert mocks["clip"].call_args.kwargs["utility_hint"] is None
        assert mocks["technique"].call_args.kwargs["game_slug"] is None


class TestGeneratorFailureIsolation:
    @pytest.mark.asyncio
    @pytest.mark.parametrize("failing", ["clip", "landing", "micro", "poster", "technique"])
    async def test_failing_generator_is_logged_and_the_rest_still_run(
        self,
        db: AsyncSession,
        source: Source,
        tmp_path: Path,
        caplog: pytest.LogCaptureFixture,
        failing: str,
    ):
        mocks = _generator_mocks(clip=_generated_clip())
        mocks[failing].side_effect = RuntimeError("boom")
        with caplog.at_level(logging.WARNING):
            with _ingest_env(tmp_path, verdict=_lineup_verdict(), generators=mocks):
                stats = await _sync(db, source)

        # Landing depends on the clip's result, so a failed clip leaves it out.
        for key, mock in mocks.items():
            if key == "landing" and failing == "clip":
                mock.assert_not_awaited()
            else:
                mock.assert_awaited_once()
        assert (stats.chapter_count, stats.error_count) == (1, 0)
        lineup = await _only_lineup(db)
        assert lineup.status == "pending_review"
        assert lineup.suggested_game_id == _GAME_ID
        warnings = [
            r for r in caplog.records
            if r.levelno == logging.WARNING and "unexpected error (non-fatal)" in r.getMessage()
        ]
        assert len(warnings) == 1
        message = warnings[0].getMessage()
        assert f"lineup_id={lineup.id}" in message
        assert f"source_id={source.id}" in message
        assert "video_id=vid_pipe_001" in message
        assert "chapter_start=0" in message
        assert "error=boom" in message
        assert warnings[0].exc_info is not None


class TestPersistedOutput:
    @pytest.mark.asyncio
    async def test_uploads_and_stores_the_classifier_chosen_frames(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        with _ingest_env(
            tmp_path, verdict=_lineup_verdict(), generators=_generator_mocks()
        ) as client:
            await _sync(db, source)

        uploads = {
            call.args[1]: call.kwargs["data"].getvalue()
            for call in client.put_object.call_args_list
        }
        # best_stand_index=2 / best_aim_index=4 are 1-based.
        assert uploads == {
            "pending/vid_pipe_001/0-stand.png": _FRAMES[1],
            "pending/vid_pipe_001/0-aim.png": _FRAMES[3],
        }
        lineup = await _only_lineup(db)
        assert lineup.stand_screenshot_url == "pending/vid_pipe_001/0-stand.png"
        assert lineup.aim_screenshot_url == "pending/vid_pipe_001/0-aim.png"
        assert lineup.attribution_author == "TestCreator"
        assert lineup.classification_confidence == pytest.approx(0.85)

    @pytest.mark.asyncio
    async def test_stores_the_classifier_codes_on_the_lineup(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        codes = ["game_hint_override", "unresolved_slug:target_zone:a-short:game=cs2"]
        with _ingest_env(
            tmp_path,
            verdict=_lineup_verdict(error_codes=list(codes)),
            generators=_generator_mocks(),
        ):
            await _sync(db, source)

        assert (await _only_lineup(db)).classification_error_codes == codes

    @pytest.mark.asyncio
    async def test_a_clean_verdict_stores_no_codes(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        with _ingest_env(
            tmp_path, verdict=_lineup_verdict(), generators=_generator_mocks()
        ):
            await _sync(db, source)

        assert (await _only_lineup(db)).classification_error_codes == []

    @pytest.mark.asyncio
    async def test_failed_classifier_skips_chapter_and_runs_no_generator(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        mocks = _generator_mocks()
        failed = ClassificationResult(success=False, error_codes=["rate_limit_error"])
        with _ingest_env(tmp_path, verdict=failed, generators=mocks) as client:
            stats = await _sync(db, source)

        assert (stats.chapter_count, stats.error_count) == (1, 0)
        client.put_object.assert_not_called()
        for mock in mocks.values():
            mock.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_upload_failure_fails_the_chapter_without_a_row(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        mocks = _generator_mocks()
        with _ingest_env(
            tmp_path, verdict=_lineup_verdict(), generators=mocks
        ) as client:
            client.put_object.side_effect = RuntimeError("minio down")
            stats = await _sync(db, source)

        assert (stats.chapter_count, stats.error_count) == (0, 1)
        for mock in mocks.values():
            mock.assert_not_awaited()
        rows = (
            await db.execute(select(Lineup).where(Lineup.youtube_video_id == VIDEO.video_id))
        ).scalars().all()
        assert rows == []

    @pytest.mark.asyncio
    async def test_classifier_disabled_keeps_chapter_with_first_and_last_frame(
        self, db: AsyncSession, source: Source, tmp_path: Path
    ):
        mocks = _generator_mocks()
        with _ingest_env(
            tmp_path, verdict=_lineup_verdict(), generators=mocks
        ) as client:
            ingestion_orchestrator.settings.enable_classifier = False
            await _sync(db, source)

        uploads = {
            call.args[1]: call.kwargs["data"].getvalue()
            for call in client.put_object.call_args_list
        }
        assert uploads == {
            "pending/vid_pipe_001/0-stand.png": _FRAMES[0],
            "pending/vid_pipe_001/0-aim.png": _FRAMES[4],
        }
        # No verdict, so no media tail: the classifier gates it.
        for mock in mocks.values():
            mock.assert_not_awaited()
