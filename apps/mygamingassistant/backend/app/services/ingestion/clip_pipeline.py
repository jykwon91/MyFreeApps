"""Scaffolding shared by the throw, landing and micro clip generators.

Holds only what the generators did identically: acquiring (and later
discarding) the source video, the two-stage throw localisation with its
structured failures, the not-a-throw / low-confidence gate, the ffmpeg cut and
MinIO upload steps, and the wide-source cut + trim offsets. Everything that
differs per generator (clip bounds, object keys, result classes, reasoning
text, persistence and its log lines) stays in the generator.

The generators' collaborators (``download_video``, ``localize_throw_with_refinement``,
``cut_clip``, ``get_storage``, ``cut_and_upload_wide_source``) are passed in by
the callers rather than imported here, so each generator module remains the
single patch point for its own external calls. Each helper also takes the
generator's own ``__name__`` logger, so records keep their original logger name
and ``<module>:`` message prefix.
"""
from __future__ import annotations

import asyncio
import logging
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Awaitable, Callable, Optional

from platform_shared.core.storable_exception_text import storable_exception_text

from app.models.game.lineup import Lineup
from app.services.classification.classification_result import ThrowTimingResult
from app.services.ingestion.frame_extractor import ClipCutError, FrameExtractionError
from app.services.ingestion.throw_localizer import RefinedThrowTiming
from app.services.ingestion.wide_source import (
    WideSourceResult,
    tight_offsets_within_source,
)
from app.services.ingestion.youtube_fetcher import VideoDownloadError



def _prefix(log: logging.Logger) -> str:
    """The ``<module>`` message prefix of a generator's ``__name__`` logger."""
    return log.name.rpartition(".")[2]


# The 0.55 gate accepts both "inferred-from-trajectory" (0.55-0.79) and direct
# observation (>=0.80); below it the dense window missed the throw. The throw
# and landing generators share this judgment.
CLIP_CONFIDENCE_GATE = 0.55


@dataclass
class StageFailure:
    """A failed pipeline stage: the structured codes and the reasoning text."""

    error_codes: list[str] = field(default_factory=list)
    reasoning: str = ""


@dataclass
class SourceVideo:
    """The acquired source video, or the failure that prevented it."""

    path: Optional[Path] = None
    failure: Optional[StageFailure] = None


@dataclass
class WideSourceOffsets:
    """What the persist step needs from the wide-source cut (all None on failure)."""

    source_key: Optional[str] = None
    trim_start_s: Optional[float] = None
    trim_end_s: Optional[float] = None


async def acquire_source_video(
    download: Callable[[str, Path], Awaitable[Path]],
    lineup: Lineup,
    video_id: str,
    video_path: Optional[Path],
    download_dir: Optional[Path],
    *,
    log: logging.Logger,
    no_download_dir_reasoning: str,
    refetch_failed_reasoning: str,
) -> SourceVideo:
    """Reuse *video_path*, or re-fetch the source by *video_id* into *download_dir*.

    A failure is returned (never raised) with the structured error codes the
    generators surface; ``refetch_failed_reasoning`` is followed by ``: <exc>``.
    """
    if video_path is not None:
        return SourceVideo(path=video_path)
    if download_dir is None:
        log.warning(
            "%s: lineup %s — no video_path and no download_dir; "
            "cannot re-fetch source",
            _prefix(log), lineup.id,
        )
        return SourceVideo(failure=StageFailure(
            error_codes=["no_download_dir"],
            reasoning=no_download_dir_reasoning,
        ))
    try:
        return SourceVideo(path=await download(video_id, download_dir))
    except VideoDownloadError as exc:
        log.warning(
            "%s: source re-fetch failed: lineup=%s video_id=%s "
            "error_type=%s message=%s",
            _prefix(log), lineup.id, video_id, exc.error_type, str(exc),
        )
        return SourceVideo(failure=StageFailure(
            error_codes=[f"download:{exc.error_type}"],
            reasoning=f"{refetch_failed_reasoning}: {exc}",
        ))


def discard_refetched_video(local_video: Path, log: logging.Logger) -> None:
    """Delete a video this call downloaded; a failed delete is logged, not raised."""
    try:
        local_video.unlink(missing_ok=True)
    except OSError as exc:
        log.warning(
            "%s: failed to delete re-fetched video: path=%s error=%s",
            _prefix(log), local_video, str(exc),
        )


async def localize_throw_or_failure(
    localize: Callable[..., Awaitable[RefinedThrowTiming]],
    lineup: Lineup,
    video_id: str,
    local_video: Path,
    *,
    chapter_start: float,
    chapter_end: float,
    utility_hint: Optional[str],
    log: logging.Logger,
) -> tuple[Optional[RefinedThrowTiming], Optional[StageFailure]]:
    """Run the two-stage throw localisation; return it, or the structured failure.

    Fails on a coarse-pass frame extraction error or an unsuccessful
    throw-timing call; gating on the verdict is :func:`throw_gate_skip`.
    """
    try:
        refined = await localize(
            local_video,
            chapter_start=chapter_start,
            chapter_end=chapter_end,
            chapter_title=lineup.chapter_title,
            utility_hint=utility_hint,
        )
    except FrameExtractionError as exc:
        log.warning(
            "%s: downscaled frame extraction failed: "
            "lineup=%s video_id=%s returncode=%s stderr=%s",
            _prefix(log), lineup.id, video_id, exc.returncode, exc.stderr[:300],
        )
        return None, StageFailure(
            error_codes=[f"frame_extract:rc={exc.returncode}"],
            reasoning=f"Downscaled frame extraction failed: {exc}",
        )

    timing = refined.timing
    if not timing.success:
        log.warning(
            "%s: throw-timing call failed: lineup=%s "
            "video_id=%s stage=%s error_codes=%s reasoning=%s",
            _prefix(log), lineup.id, video_id, refined.stage,
            timing.error_codes, timing.reasoning,
        )
        return None, StageFailure(
            error_codes=list(timing.error_codes),
            reasoning=timing.reasoning,
        )
    return refined, None


def throw_gate_skip(timing: ThrowTimingResult) -> Optional[dict]:
    """Result kwargs for a skip on the shared gate, or None when the throw passes.

    Order is not-a-throw, then low confidence. Callers spread the kwargs into
    their own result class next to ``status="skipped"``.
    """
    if not timing.is_lineup_throw:
        return {
            "skip_reason": "not_a_throw",
            "is_lineup_throw": False,
            "confidence": timing.confidence,
            "reasoning": timing.reasoning,
        }
    if timing.confidence is None or timing.confidence < CLIP_CONFIDENCE_GATE:
        return {
            "skip_reason": f"low_confidence:{timing.confidence}",
            "is_lineup_throw": True,
            "confidence": timing.confidence,
            "reasoning": timing.reasoning,
        }
    return None


async def cut_clip_or_failure(
    cut: Callable[[Path, float, float], Awaitable[bytes]],
    lineup: Lineup,
    video_id: str,
    local_video: Path,
    clip_start: float,
    clip_duration: float,
    *,
    log: logging.Logger,
    reasoning_prefix: str,
) -> tuple[Optional[bytes], Optional[StageFailure]]:
    """ffmpeg-cut the clip; return its bytes, or the structured failure."""
    try:
        return await cut(local_video, clip_start, clip_duration), None
    except ClipCutError as exc:
        log.warning(
            "%s: clip cut failed: lineup=%s video_id=%s "
            "start=%.2f dur=%.2f returncode=%s stderr=%s",
            _prefix(log), lineup.id, video_id, clip_start, clip_duration,
            exc.returncode, exc.stderr[:300],
        )
        return None, StageFailure(
            error_codes=[f"clip_cut:rc={exc.returncode}"],
            reasoning=f"{reasoning_prefix}: {exc}",
        )


async def upload_mp4(storage, key: str, data: bytes) -> None:
    """Upload *data* as ``video/mp4`` off the event loop.

    ``upload_file`` is a blocking minio put_object and a clip MP4 is far larger
    than a PNG screenshot, so it must not run on the loop.
    """
    loop = asyncio.get_running_loop()
    await loop.run_in_executor(None, storage.upload_file, key, data, "video/mp4")


async def upload_clip_or_failure(
    get_storage: Callable[[], object],
    lineup: Lineup,
    key: str,
    data: bytes,
    *,
    log: logging.Logger,
    reasoning_prefix: str,
) -> Optional[StageFailure]:
    """Upload the clip under *key*; return the structured failure, or None."""
    try:
        await upload_mp4(get_storage(), key, data)
    except Exception as exc:
        log.warning(
            "%s: clip upload failed: lineup=%s key=%s error=%s",
            _prefix(log), lineup.id, key, str(exc),
        )
        return StageFailure(
            error_codes=["clip_upload_failed"],
            reasoning=f"{reasoning_prefix}: {storable_exception_text(exc)}",
        )
    return None


async def cut_wide_source_with_offsets(
    cut_and_upload: Callable[..., Awaitable[WideSourceResult]],
    *,
    local_video: Path,
    video_id: str,
    chapter_start: float,
    chapter_end: float,
    source_key: str,
    log: logging.Logger,
    lineup_id: uuid.UUID,
    clip_start: float,
    clip_duration: float,
) -> WideSourceOffsets:
    """Best-effort wider trim-editor source, plus the tight clip's offsets in it.

    On failure the row keeps the legacy posture (all fields None) so the tight
    clip is still persisted; the widen-source backfill retries later.
    """
    wide = await cut_and_upload(
        local_video=local_video,
        video_id=video_id,
        chapter_start=chapter_start,
        chapter_end=chapter_end,
        source_key=source_key,
        log_prefix=_prefix(log),
        lineup_id=lineup_id,
    )
    if not wide.succeeded:
        return WideSourceOffsets()
    assert wide.source_start_s is not None  # narrow for type checker
    trim_start_s, trim_end_s = tight_offsets_within_source(
        tight_start=clip_start,
        tight_duration=clip_duration,
        source_start=wide.source_start_s,
    )
    return WideSourceOffsets(
        source_key=wide.source_key,
        trim_start_s=trim_start_s,
        trim_end_s=trim_end_s,
    )
