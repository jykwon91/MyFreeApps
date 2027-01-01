"""Characterisation tests for the three clip generators' shared scaffolding.

Pins what the per-generator suites do not: the exact rendered WARNING / INFO
log lines, the ``reasoning`` / ``error_codes`` strings on each failure, the
arguments of the MinIO upload and the ffmpeg cut, and the re-fetched-video
cleanup. Written against the pre-refactor code (the download -> localise ->
cut -> upload -> persist scaffolding duplicated across ``clip_generator``,
``landing_clip_generator`` and ``micro_clip_generator``) and kept unchanged
through the extraction into ``clip_pipeline``, so any drift in those strings
fails here.
"""
from __future__ import annotations

import logging
import types
import uuid
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.services.classification.classification_result import ThrowTimingResult
from app.services.ingestion.clip_generation_result import ClipGenerationResult
from app.services.ingestion.clip_generator import generate_clip_for_lineup
from app.services.ingestion.frame_extractor import ClipCutError, FrameExtractionError
from app.services.ingestion.landing_clip_generation_result import (
    LandingClipGenerationResult,
)
from app.services.ingestion.landing_clip_generator import (
    generate_landing_clip_for_lineup,
)
from app.services.ingestion.micro_clip_generator import generate_micro_clips_for_lineup
from app.services.ingestion.throw_localizer import (
    STAGE_REFINED,
    RefinedThrowTiming,
)
from app.services.ingestion.wide_source import WideSourceResult
from app.services.ingestion.youtube_fetcher import VideoDownloadError

_CLIP = "app.services.ingestion.clip_generator"
_LANDING = "app.services.ingestion.landing_clip_generator"
_MICRO = "app.services.ingestion.micro_clip_generator"
_HELPERS = "app.services.ingestion.micro_clip_helpers"
_MP4 = b"\x00\x00\x00\x18ftypmp42"
_VID = "vid123"
_CHAPTER = (10.0, 40.0)


def _lineup() -> types.SimpleNamespace:
    return types.SimpleNamespace(
        id=uuid.uuid4(),
        youtube_video_id=_VID,
        chapter_title="B smoke",
        technique=None,
        clip_url=None,
        clip_url_original=None,
        stand_clip_url=None,
        aim_clip_url=None,
    )


def _settings() -> MagicMock:
    s = MagicMock()
    s.enable_classifier = True
    s.anthropic_api_key = "sk-test"
    s.clip_source_pre_seconds = 5.0
    s.clip_source_post_seconds = 5.0
    return s


def _refined(**timing_kw) -> RefinedThrowTiming:
    base = dict(
        success=True, is_lineup_throw=True, release_index=2,
        result_index=4, confidence=0.8, reasoning="ok",
    )
    base.update(timing_kw)
    timing = ThrowTimingResult(**base)
    return RefinedThrowTiming(
        timing=timing,
        frame_timestamps=[12.0, 20.0, 24.0, 28.0, 30.0, 32.0, 34.0, 36.0],
        stage=STAGE_REFINED,
        coarse_timing=timing,
    )


def _messages(
    caplog: pytest.LogCaptureFixture, level: int, logger_name: str,
) -> list[str]:
    """Rendered messages at *level*, asserting they all come from *logger_name*."""
    records = [r for r in caplog.records if r.levelno == level]
    assert {r.name for r in records} <= {logger_name}
    return [r.getMessage() for r in records]


def _wide_ok(key: str) -> WideSourceResult:
    return WideSourceResult(
        source_key=key, source_start_s=5.0, source_duration_s=40.0,
    )


def _video(tmp_path: Path) -> Path:
    path = tmp_path / "v.mp4"
    path.write_bytes(b"src")
    return path


# ---------------------------------------------------------------------------
# Throw clip + landing clip (backfill path): the same scaffolding, two modules
# ---------------------------------------------------------------------------

class _Gen:
    """One generator under test: its module, entry point and result class."""

    def __init__(self, *, mod, prefix, call, result_cls, key, source_key,
                 cut_reasoning, upload_reasoning, persist_code,
                 persist_reasoning, persist_log, persist_attr, ok_log):
        self.mod = mod
        self.prefix = prefix
        self.call = call
        self.result_cls = result_cls
        self.key = key
        self.source_key = source_key
        self.cut_reasoning = cut_reasoning
        self.upload_reasoning = upload_reasoning
        self.persist_code = persist_code
        self.persist_reasoning = persist_reasoning
        self.persist_log = persist_log
        self.persist_attr = persist_attr
        self.ok_log = ok_log


_THROW = _Gen(
    mod=_CLIP, prefix="clip_generator", call=generate_clip_for_lineup,
    result_cls=ClipGenerationResult,
    key=f"pending/{_VID}/10-clip.mp4",
    source_key=f"pending/{_VID}/10-clip-source.mp4",
    cut_reasoning="ffmpeg clip cut failed",
    upload_reasoning="MinIO clip upload failed",
    persist_code="clip_url_persist_failed",
    persist_reasoning="clip_url commit failed",
    persist_log="clip_url persist failed (object uploaded, column not "
                "committed; backfill is idempotent)",
    persist_attr="set_clip_url",
    ok_log="clip generated",
)
_LANDING_GEN = _Gen(
    mod=_LANDING, prefix="landing_clip_generator",
    call=generate_landing_clip_for_lineup,
    result_cls=LandingClipGenerationResult,
    key=f"pending/{_VID}/10-landing.mp4",
    source_key=f"pending/{_VID}/10-landing-source.mp4",
    cut_reasoning="ffmpeg landing-clip cut failed",
    upload_reasoning="MinIO landing-clip upload failed",
    persist_code="landing_clip_url_persist_failed",
    persist_reasoning="landing_clip_url commit failed",
    persist_log="landing_clip_url persist failed (object uploaded, column "
                "not committed; backfill is idempotent)",
    persist_attr="set_landing_clip_url",
    ok_log="clip generated",
)
_GENS = [pytest.param(_THROW, id="throw"), pytest.param(_LANDING_GEN, id="landing")]


async def _run(gen: _Gen, *, video_path=None, download_dir=None,
               refined=None, cut=None, storage=None, download=None,
               wide=None, persist=None, lineup=None):
    """Run *gen* with every external patched; returns (result, mocks)."""
    refined = refined if refined is not None else _refined()
    cut = cut if cut is not None else AsyncMock(return_value=_MP4)
    storage = storage if storage is not None else MagicMock()
    download = download if download is not None else AsyncMock()
    wide = wide if wide is not None else AsyncMock(
        return_value=_wide_ok(gen.source_key)
    )
    persist = persist if persist is not None else AsyncMock()
    localize = AsyncMock(return_value=refined)
    mocks = types.SimpleNamespace(
        cut=cut, storage=storage, download=download, wide=wide, persist=persist,
        localize=localize,
    )
    with (
        patch(f"{gen.mod}.settings", _settings()),
        patch(f"{gen.mod}.localize_throw_with_refinement", new=localize),
        patch(f"{gen.mod}.cut_clip", new=cut),
        patch(f"{gen.mod}.get_storage", return_value=storage),
        patch(f"{gen.mod}.download_video", new=download),
        patch(f"{gen.mod}.cut_and_upload_wide_source", new=wide),
        patch(f"{gen.mod}.lineup_repo.{gen.persist_attr}", new=persist),
    ):
        result = await gen.call(
            MagicMock(), lineup or _lineup(),
            chapter_start=_CHAPTER[0], chapter_end=_CHAPTER[1],
            video_path=video_path, download_dir=download_dir,
        )
    return result, mocks


@pytest.mark.parametrize("gen", _GENS)
class TestSharedScaffolding:
    @pytest.mark.asyncio
    async def test_refetch_without_download_dir(self, gen, caplog):
        caplog.set_level(logging.WARNING)
        lineup = _lineup()
        result, _ = await _run(gen, lineup=lineup)
        assert result == gen.result_cls(
            status="failed",
            error_codes=["no_download_dir"],
            reasoning="Re-fetch requested but no download_dir provided",
        )
        assert _messages(caplog, logging.WARNING, gen.mod) == [
            f"{gen.prefix}: lineup {lineup.id} — no video_path and no "
            "download_dir; cannot re-fetch source"
        ]

    @pytest.mark.asyncio
    async def test_download_failure(self, gen, caplog, tmp_path):
        caplog.set_level(logging.WARNING)
        lineup = _lineup()
        exc = VideoDownloadError(
            "blocked", video_id=_VID, error_type="forbidden", original=Exception(),
        )
        result, _ = await _run(
            gen, lineup=lineup, download_dir=tmp_path,
            download=AsyncMock(side_effect=exc),
        )
        assert result == gen.result_cls(
            status="failed",
            error_codes=["download:forbidden"],
            reasoning=f"Video re-fetch failed: {exc}",
        )
        assert _messages(caplog, logging.WARNING, gen.mod) == [
            f"{gen.prefix}: source re-fetch failed: lineup={lineup.id} "
            f"video_id={_VID} error_type=forbidden message={exc}"
        ]

    @pytest.mark.asyncio
    async def test_frame_extraction_failure(self, gen, caplog, tmp_path):
        caplog.set_level(logging.WARNING)
        lineup = _lineup()
        exc = FrameExtractionError(
            "boom", timestamp=1.0, returncode=7, stderr="E" * 400,
        )
        with (
            patch(f"{gen.mod}.settings", _settings()),
            patch(f"{gen.mod}.localize_throw_with_refinement",
                  new=AsyncMock(side_effect=exc)),
        ):
            result = await gen.call(
                MagicMock(), lineup, chapter_start=10.0, chapter_end=40.0,
                video_path=_video(tmp_path),
            )
        assert result == gen.result_cls(
            status="failed",
            error_codes=["frame_extract:rc=7"],
            reasoning=f"Downscaled frame extraction failed: {exc}",
        )
        assert _messages(caplog, logging.WARNING, gen.mod) == [
            f"{gen.prefix}: downscaled frame extraction failed: "
            f"lineup={lineup.id} video_id={_VID} returncode=7 "
            f"stderr={'E' * 300}"
        ]

    @pytest.mark.asyncio
    async def test_throw_timing_failure(self, gen, caplog, tmp_path):
        caplog.set_level(logging.WARNING)
        lineup = _lineup()
        result, _ = await _run(
            gen, lineup=lineup, video_path=_video(tmp_path),
            refined=_refined(
                success=False, error_codes=["claude:429"], reasoning="rl",
            ),
        )
        assert result == gen.result_cls(
            status="failed", error_codes=["claude:429"], reasoning="rl",
        )
        assert _messages(caplog, logging.WARNING, gen.mod) == [
            f"{gen.prefix}: throw-timing call failed: lineup={lineup.id} "
            f"video_id={_VID} stage={STAGE_REFINED} "
            "error_codes=['claude:429'] reasoning=rl"
        ]

    @pytest.mark.asyncio
    async def test_not_a_throw_and_low_confidence_skips(self, gen, tmp_path):
        result, _ = await _run(
            gen, video_path=_video(tmp_path),
            refined=_refined(is_lineup_throw=False, confidence=0.9),
        )
        assert result == gen.result_cls(
            status="skipped", skip_reason="not_a_throw",
            is_lineup_throw=False, confidence=0.9, reasoning="ok",
        )
        result, _ = await _run(
            gen, video_path=_video(tmp_path), refined=_refined(confidence=0.54),
        )
        assert result == gen.result_cls(
            status="skipped", skip_reason="low_confidence:0.54",
            is_lineup_throw=True, confidence=0.54, reasoning="ok",
        )
        result, _ = await _run(
            gen, video_path=_video(tmp_path), refined=_refined(confidence=None),
        )
        assert result.skip_reason == "low_confidence:None"

    @pytest.mark.asyncio
    async def test_cut_failure(self, gen, caplog, tmp_path):
        caplog.set_level(logging.WARNING)
        lineup = _lineup()
        exc = ClipCutError(
            "bad", start=1.0, duration=2.0, returncode=3, stderr="S" * 400,
        )
        result, mocks = await _run(
            gen, lineup=lineup, video_path=_video(tmp_path),
            cut=AsyncMock(side_effect=exc),
        )
        assert result.status == "failed"
        assert result.error_codes == ["clip_cut:rc=3"]
        assert result.reasoning == f"{gen.cut_reasoning}: {exc}"
        msgs = _messages(caplog, logging.WARNING, gen.mod)
        assert len(msgs) == 1
        assert msgs[0].startswith(
            f"{gen.prefix}: clip cut failed: lineup={lineup.id} "
            f"video_id={_VID} start="
        )
        assert msgs[0].endswith(f"returncode=3 stderr={'S' * 300}")
        mocks.storage.upload_file.assert_not_called()

    @pytest.mark.asyncio
    async def test_upload_failure(self, gen, caplog, tmp_path):
        caplog.set_level(logging.WARNING)
        lineup = _lineup()
        storage = MagicMock()
        storage.upload_file.side_effect = RuntimeError("minio down")
        result, mocks = await _run(
            gen, lineup=lineup, video_path=_video(tmp_path), storage=storage,
        )
        assert result.status == "failed"
        assert result.error_codes == ["clip_upload_failed"]
        assert result.reasoning.startswith(f"{gen.upload_reasoning}: ")
        assert "minio down" in result.reasoning
        assert _messages(caplog, logging.WARNING, gen.mod) == [
            f"{gen.prefix}: clip upload failed: lineup={lineup.id} "
            f"key={gen.key} error=minio down"
        ]
        mocks.wide.assert_not_awaited()
        mocks.persist.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_persist_failure(self, gen, caplog, tmp_path):
        caplog.set_level(logging.WARNING)
        lineup = _lineup()
        result, _ = await _run(
            gen, lineup=lineup, video_path=_video(tmp_path),
            persist=AsyncMock(side_effect=RuntimeError("db gone")),
        )
        assert result.status == "failed"
        assert result.error_codes == [gen.persist_code]
        assert result.reasoning.startswith(f"{gen.persist_reasoning}: ")
        assert "db gone" in result.reasoning
        assert _messages(caplog, logging.WARNING, gen.mod) == [
            f"{gen.prefix}: {gen.persist_log}: lineup={lineup.id} "
            f"key={gen.key} error=db gone"
        ]

    @pytest.mark.asyncio
    async def test_generated_uploads_cuts_and_persists(
        self, gen, caplog, tmp_path,
    ):
        caplog.set_level(logging.INFO)
        lineup = _lineup()
        video = _video(tmp_path)
        result, mocks = await _run(gen, lineup=lineup, video_path=video)
        assert result.status == "generated"
        assert result.clip_key == gen.key
        mocks.storage.upload_file.assert_called_once_with(gen.key, _MP4, "video/mp4")
        cut_args = mocks.cut.await_args.args
        assert cut_args[0] == video
        mocks.wide.assert_awaited_once_with(
            local_video=video, video_id=_VID, chapter_start=10.0,
            chapter_end=40.0, source_key=gen.source_key,
            log_prefix=gen.prefix, lineup_id=lineup.id,
        )
        persist_kwargs = mocks.persist.await_args.kwargs
        assert mocks.persist.await_args.args[2] == gen.key
        assert persist_kwargs["source_key"] == gen.source_key
        assert persist_kwargs["trim_start_s"] == pytest.approx(cut_args[1] - 5.0)
        assert persist_kwargs["trim_end_s"] == pytest.approx(
            cut_args[1] + cut_args[2] - 5.0
        )
        info = _messages(caplog, logging.INFO, gen.mod)
        assert len(info) == 1
        assert info[0].startswith(
            f"{gen.prefix}: {gen.ok_log}: lineup={lineup.id} video_id={_VID} "
            f"key={gen.key} "
        )
        assert video.exists()  # a reused video is never deleted

    @pytest.mark.asyncio
    async def test_wide_failure_persists_legacy_posture(self, gen, tmp_path):
        _, mocks = await _run(
            gen, video_path=_video(tmp_path),
            wide=AsyncMock(return_value=WideSourceResult(
                error_codes=["wide_source_cut:rc=1"],
            )),
        )
        kwargs = mocks.persist.await_args.kwargs
        assert kwargs == {
            "source_key": None, "trim_start_s": None, "trim_end_s": None,
        }

    @pytest.mark.asyncio
    async def test_confidence_gate_boundary(self, gen, tmp_path):
        passes, _ = await _run(
            gen, video_path=_video(tmp_path), refined=_refined(confidence=0.55),
        )
        assert passes.status == "generated"
        skipped, _ = await _run(
            gen, video_path=_video(tmp_path), refined=_refined(confidence=0.549),
        )
        assert skipped.status == "skipped"
        assert skipped.skip_reason == "low_confidence:0.549"

    @pytest.mark.asyncio
    async def test_localizer_receives_chapter_title_and_bounds(self, gen, tmp_path):
        _, mocks = await _run(gen, video_path=_video(tmp_path))
        mocks.localize.assert_awaited_once()
        assert mocks.localize.await_args.kwargs == {
            "chapter_start": 10.0,
            "chapter_end": 40.0,
            "chapter_title": "B smoke",
            "utility_hint": None,
        }

    @pytest.mark.asyncio
    async def test_log_templates_stay_per_generator(self, gen, caplog, tmp_path):
        """record.msg (the template Sentry groups on) is the generator's own
        literal, not a shared '%s: ...' template with the prefix as an arg."""
        caplog.set_level(logging.WARNING)
        await _run(gen)
        await _run(
            gen, download_dir=tmp_path,
            download=AsyncMock(side_effect=VideoDownloadError(
                "x", video_id=_VID, error_type="forbidden", original=Exception(),
            )),
        )
        assert [r.msg for r in caplog.records] == [
            f"{gen.prefix}: lineup %s — no video_path and no download_dir; "
            "cannot re-fetch source",
            f"{gen.prefix}: source re-fetch failed: lineup=%s video_id=%s "
            "error_type=%s message=%s",
        ]

    @pytest.mark.asyncio
    async def test_refetched_video_deleted_and_delete_failure_logged(
        self, gen, caplog, tmp_path,
    ):
        caplog.set_level(logging.WARNING)
        fetched = _video(tmp_path)
        result, _ = await _run(
            gen, download_dir=tmp_path, download=AsyncMock(return_value=fetched),
        )
        assert result.status == "generated"
        assert not fetched.exists()

        stuck = MagicMock(spec=Path)
        stuck.unlink.side_effect = OSError("busy")
        stuck.__str__.return_value = "/tmp/stuck.mp4"
        await _run(
            gen, download_dir=tmp_path, download=AsyncMock(return_value=stuck),
        )
        assert _messages(caplog, logging.WARNING, gen.mod) == [
            f"{gen.prefix}: failed to delete re-fetched video: "
            "path=/tmp/stuck.mp4 error=busy"
        ]
        stuck.unlink.assert_called_once_with(missing_ok=True)


# ---------------------------------------------------------------------------
# Micro clips: download scaffolding + per-side cut/upload/persist strings
# ---------------------------------------------------------------------------

async def _run_micro(*, video_path=None, download_dir=None, download=None,
                     cut=None, storage=None, persist_stand=None,
                     persist_aim=None, lineup=None):
    storage = storage if storage is not None else MagicMock()
    cut = cut if cut is not None else AsyncMock(return_value=_MP4)
    persist_stand = persist_stand if persist_stand is not None else AsyncMock()
    persist_aim = persist_aim if persist_aim is not None else AsyncMock()
    with (
        patch(f"{_MICRO}.settings", _settings()),
        patch(f"{_MICRO}.download_video",
              new=download if download is not None else AsyncMock()),
        patch(f"{_HELPERS}.cut_clip", new=cut),
        patch(f"{_HELPERS}.get_storage", return_value=storage),
        patch(f"{_MICRO}.lineup_repo.set_stand_clip_url", new=persist_stand),
        patch(f"{_MICRO}.lineup_repo.set_aim_clip_url", new=persist_aim),
        patch(f"{_HELPERS}._resolve_stand_ts",
              new=AsyncMock(return_value=(30.0, [], ""))),
        patch(f"{_HELPERS}._resolve_aim_ts",
              new=AsyncMock(return_value=(33.0, [], ""))),
        patch(f"{_MICRO}._resolve_stand_ts",
              new=AsyncMock(return_value=(30.0, [], ""))),
        patch(f"{_MICRO}._resolve_aim_ts",
              new=AsyncMock(return_value=(33.0, [], ""))),
    ):
        return await generate_micro_clips_for_lineup(
            MagicMock(), lineup or _lineup(),
            chapter_start=10.0, chapter_end=40.0,
            video_path=video_path, download_dir=download_dir,
            precomputed_release_ts=35.0,
        ), types.SimpleNamespace(storage=storage, cut=cut)


class TestMicroScaffolding:
    @pytest.mark.asyncio
    async def test_refetch_without_download_dir(self, caplog):
        caplog.set_level(logging.WARNING)
        lineup = _lineup()
        result, _ = await _run_micro(lineup=lineup)
        assert result.stand_status == result.aim_status == "failed"
        assert result.stand_error_codes == result.aim_error_codes == [
            "no_download_dir"
        ]
        assert result.reasoning == "re-fetch requested but no download_dir provided"
        assert _messages(caplog, logging.WARNING, _MICRO) == [
            f"micro_clip_generator: lineup {lineup.id} — no video_path and no "
            "download_dir; cannot re-fetch source"
        ]

    @pytest.mark.asyncio
    async def test_download_failure(self, caplog, tmp_path):
        caplog.set_level(logging.WARNING)
        lineup = _lineup()
        exc = VideoDownloadError(
            "blocked", video_id=_VID, error_type="forbidden", original=Exception(),
        )
        result, _ = await _run_micro(
            lineup=lineup, download_dir=tmp_path,
            download=AsyncMock(side_effect=exc),
        )
        assert result.stand_error_codes == result.aim_error_codes == [
            "download:forbidden"
        ]
        assert result.reasoning == f"video re-fetch failed: {exc}"
        assert _messages(caplog, logging.WARNING, _MICRO) == [
            f"micro_clip_generator: source re-fetch failed: lineup={lineup.id} "
            f"video_id={_VID} error_type=forbidden message={exc}"
        ]

    @pytest.mark.asyncio
    async def test_log_template_stays_per_generator(self, caplog):
        caplog.set_level(logging.WARNING)
        await _run_micro()
        assert [r.msg for r in caplog.records] == [
            "micro_clip_generator: lineup %s — no video_path and no "
            "download_dir; cannot re-fetch source"
        ]

    @pytest.mark.asyncio
    async def test_generated_both_sides(self, caplog, tmp_path):
        caplog.set_level(logging.INFO)
        lineup = _lineup()
        video = _video(tmp_path)
        result, mocks = await _run_micro(lineup=lineup, video_path=video)
        assert result.stand_clip_key == f"pending/{_VID}/10-stand-micro.mp4"
        assert result.aim_clip_key == f"pending/{_VID}/10-aim-micro.mp4"
        assert [c.args for c in mocks.storage.upload_file.call_args_list] == [
            (f"pending/{_VID}/10-stand-micro.mp4", _MP4, "video/mp4"),
            (f"pending/{_VID}/10-aim-micro.mp4", _MP4, "video/mp4"),
        ]
        assert [c.args[1:] for c in mocks.cut.await_args_list] == [
            (27.0, 3.0), (32.0, 1.0),
        ]
        info = _messages(caplog, logging.INFO, _HELPERS)
        assert len(info) == 2
        assert info[0].startswith(
            f"micro_clip_helpers: stand clip generated: lineup={lineup.id} "
            f"video_id={_VID} key=pending/{_VID}/10-stand-micro.mp4 anchor_ts=27.00 "
        )
        assert info[1].startswith(
            f"micro_clip_helpers: aim clip generated: lineup={lineup.id} "
            f"video_id={_VID} key=pending/{_VID}/10-aim-micro.mp4 anchor_ts=32.00 "
        )

    @pytest.mark.asyncio
    async def test_cut_upload_persist_failures_per_side(self, caplog, tmp_path):
        caplog.set_level(logging.WARNING)
        lineup = _lineup()
        video = _video(tmp_path)
        cut_exc = ClipCutError(
            "bad", start=1.0, duration=2.0, returncode=3, stderr="S" * 400,
        )
        result, _ = await _run_micro(
            lineup=lineup, video_path=video,
            cut=AsyncMock(side_effect=cut_exc),
        )
        assert result.stand_error_codes == result.aim_error_codes == [
            "clip_cut:rc=3"
        ]
        cut_msgs = _messages(caplog, logging.WARNING, _HELPERS)
        assert len(cut_msgs) == 2
        assert cut_msgs[0].startswith(
            f"micro_clip_helpers: stand clip cut failed: lineup={lineup.id} "
            f"video_id={_VID} start=27.00 dur=3.00 returncode=3 "
        )

        caplog.clear()
        storage = MagicMock()
        storage.upload_file.side_effect = RuntimeError("minio down")
        result, _ = await _run_micro(
            lineup=lineup, video_path=video, storage=storage,
        )
        assert result.stand_error_codes == result.aim_error_codes == [
            "clip_upload_failed"
        ]
        assert _messages(caplog, logging.WARNING, _HELPERS) == [
            f"micro_clip_helpers: stand clip upload failed: lineup={lineup.id} "
            f"key=pending/{_VID}/10-stand-micro.mp4 error=minio down",
            f"micro_clip_helpers: aim clip upload failed: lineup={lineup.id} "
            f"key=pending/{_VID}/10-aim-micro.mp4 error=minio down",
        ]

        caplog.clear()
        result, _ = await _run_micro(
            lineup=lineup, video_path=video,
            persist_stand=AsyncMock(side_effect=RuntimeError("db gone")),
        )
        assert result.stand_error_codes == ["stand_clip_url_persist_failed"]
        assert result.aim_status == "generated"
        assert _messages(caplog, logging.WARNING, _HELPERS) == [
            "micro_clip_helpers: stand_clip_url persist failed (object "
            "uploaded, column not committed; backfill is idempotent): "
            f"lineup={lineup.id} key=pending/{_VID}/10-stand-micro.mp4 "
            "error=db gone",
        ]

    @pytest.mark.asyncio
    async def test_refetched_video_deleted_and_delete_failure_logged(
        self, caplog, tmp_path,
    ):
        caplog.set_level(logging.WARNING)
        fetched = _video(tmp_path)
        result, _ = await _run_micro(
            download_dir=tmp_path, download=AsyncMock(return_value=fetched),
        )
        assert result.stand_status == "generated"
        assert not fetched.exists()

        stuck = MagicMock(spec=Path)
        stuck.unlink.side_effect = OSError("busy")
        stuck.__str__.return_value = "/tmp/stuck.mp4"
        await _run_micro(
            download_dir=tmp_path, download=AsyncMock(return_value=stuck),
        )
        assert _messages(caplog, logging.WARNING, _MICRO) == [
            "micro_clip_generator: failed to delete re-fetched video: "
            "path=/tmp/stuck.mp4 error=busy"
        ]
        stuck.unlink.assert_called_once_with(missing_ok=True)
