"""Clip generator — produce a short gif-style throw clip for one lineup.

The two ingested stills (stand + aim) structurally cannot represent a lineup:
a lineup is a *motion*. This service localises the throw within its source
chapter and cuts a tight, muted, looping MP4 around it so the glance board can
autoplay it like a gif. The stills remain the always-valid fallback — a clip
is best-effort and never required for a lineup to be usable.

End-to-end (the frozen design contract, pr2-clip-localization-design.md):

  1. Sample a dense frame window over the throw portion of the chapter
     (``frame_extractor.clip_window_timestamps`` — trims the walk-in / talk
     lead-in).
  2. Downscale-extract those frames (cheap; throw *timing* doesn't need full
     pixels).
  3. Ask Claude to localise the RELEASE and RESULT frames
     (``classify_throw_timing_from_frames`` — a separate code path from the
     game/map grid classifier).
  4. Gate: skip (keep stills) when it is not a throw, confidence < 0.55, or no
     release frame was found.
  5. Turn the release index back into a timestamp, compute a tight
     ~2s clip window anchored entirely on release_ts, clamp to the chapter.
  6. Re-use the already-downloaded video (ingest) or re-fetch it by
     ``youtube_video_id`` (backfill), cut + encode a small muted MP4, upload
     to MinIO under a deterministic key, and persist the bare key on the row.

Failure handling (rules/no-bandaid-solutions.md +
rules/check-third-party-error-codes.md): yt-dlp / ffmpeg / Claude failures are
captured with their structured codes, logged at WARNING with the reason, and
returned as ``status="failed"`` with ``error_codes``. ``clip_url`` is left
NULL and the lineup stays fully usable from its stills. Nothing silent-fails.
"""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.storable_exception_text import storable_exception_text

from app.core.config import settings
from app.core.storage import get_storage
from app.models.game.lineup import Lineup
from app.repositories.game import lineup_repo
from app.services.ingestion.clip_generation_result import ClipGenerationResult
from app.services.ingestion.clip_pipeline import (
    acquire_source_video,
    cut_clip_or_failure,
    cut_wide_source_with_offsets,
    discard_refetched_video,
    localize_throw_or_failure,
    throw_gate_skip,
    upload_clip_or_failure,
)
from app.services.ingestion.frame_extractor import cut_clip
from app.services.ingestion.throw_framing import (
    pre_release_seconds_for_technique,
)
from app.services.ingestion.throw_localizer import (
    localize_throw_with_refinement,
)
from app.services.ingestion.wide_source import cut_and_upload_wide_source
from app.services.ingestion.youtube_fetcher import download_video

logger = logging.getLogger(__name__)

# Frozen design-contract constants. (The 0.55 confidence gate lives in
# ``clip_pipeline.CLIP_CONFIDENCE_GATE``, shared with the landing generator.)
# Throw clip is anchored ENTIRELY on release_ts: the throw pane's job is the
# throw MOTION (windup → release → follow-through), which spans ~0.4-0.9s
# pre-release windup + ~0.5-1.0s post-release follow-through. Earlier 2.0s
# lead-in showed ~1s of LOCKED AIM before windup — duplicating the AIM pane
# and surfaced as "THROW clip ~1s too long" on lineup 7bd971c3 (2026-05-24).
# Tail unchanged: prior `result_ts + 1.5s` was already replaced (PR #755) with
# release-anchored 1.0s because result_ts is the "first visible wisp"
# (1.5-3.0s after release) → bloom belongs in LANDING, not THROW.
# This is the STANDING default; moving throws (jump/run/walk) widen the PRE
# pad per-lineup via throw_framing.pre_release_seconds_for_technique() so the
# windup is in frame without re-showing the AIM pane on standing throws.
_PRE_RELEASE_SECONDS = 1.0
_POST_RELEASE_SECONDS = 1.0
# Below this the chapter-clamped window is unusable → skip.
_ABSOLUTE_MIN_CLIP_SECONDS = 1.0


def pending_clip_key(video_id: str, chapter_start_seconds: float) -> str:
    """Deterministic MinIO key for a lineup's clip.

    Parallel to the ingestion screenshot keys
    (``pending/{video_id}/{start}-{slot}.png``) — and, like them, ingested
    rows keep this key after the operator accepts them (accept does not
    re-key MinIO objects). One key per (video, chapter start) makes the
    backfill idempotent: re-running overwrites the same object instead of
    orphaning a new one.
    """
    return f"pending/{video_id}/{int(chapter_start_seconds)}-clip.mp4"


def pending_clip_source_key(video_id: str, chapter_start_seconds: float) -> str:
    """Deterministic MinIO key for a lineup's wider source clip.

    Companion to :func:`pending_clip_key` — the trim editor reads from this
    wider clip via ``clip_url_original``. Distinct key suffix (``-source``)
    so the tight served clip and the wider trim source coexist in MinIO and
    a backfill run overwrites only the wide one without touching the tight
    bytes the glance board autoplays. One key per (video, chapter start)
    matches :func:`pending_clip_key`'s idempotence — re-running the
    widen-source backfill overwrites the same object instead of orphaning
    a new one.
    """
    return f"pending/{video_id}/{int(chapter_start_seconds)}-clip-source.mp4"


def _compute_clip_bounds(
    release_ts: float,
    chapter_start: float,
    chapter_end: float,
    pre_release_seconds: float = _PRE_RELEASE_SECONDS,
) -> Optional[tuple[float, float]]:
    """Return ``(clip_start, clip_duration)`` seconds, or None if too short.

    [release - pre_release_seconds, release + _POST_RELEASE_SECONDS] clamped
    to the chapter. The throw pane's job is the throw MOTION; anchoring the
    tail on release_ts (not result_ts, the "first visible wisp") keeps the
    clip tight on the action. ``pre_release_seconds`` is movement-aware — the
    caller widens it for jump/run/walk throws so the windup is in frame (see
    ``throw_framing``) — and defaults to the standing ``_PRE_RELEASE_SECONDS``.
    Returns None when the chapter-clamped window is shorter than
    ``_ABSOLUTE_MIN_CLIP_SECONDS`` so the caller skips.
    """
    start = max(release_ts - pre_release_seconds, chapter_start)
    end = min(release_ts + _POST_RELEASE_SECONDS, chapter_end)
    duration = end - start

    if duration < _ABSOLUTE_MIN_CLIP_SECONDS:
        return None
    return start, duration


async def generate_clip_for_lineup(
    db: AsyncSession,
    lineup: Lineup,
    *,
    chapter_start: float,
    chapter_end: float,
    video_path: Optional[Path] = None,
    download_dir: Optional[Path] = None,
    utility_hint: Optional[str] = None,
) -> ClipGenerationResult:
    """Localise the throw and cut a clip for *lineup*; persist ``clip_url``.

    Args:
        db: Active async session. On success the bare clip key is committed
            via ``lineup_repo.set_clip_url`` (its own one-column commit — a
            clip failure must not roll back the already-committed lineup).
        lineup: The row to clip. ``youtube_video_id`` must be set (manual
            uploads have no source video — caller must not call this for
            them).
        chapter_start / chapter_end: The source chapter bounds in seconds.
            Ingest passes the parsed ``Chapter``; backfill re-derives the end
            from the re-fetched video metadata (this service does not store
            it).
        video_path: An already-downloaded source video to reuse (ingest). When
            None the video is re-fetched by ``youtube_video_id`` (backfill)
            into *download_dir* and deleted afterwards.
        download_dir: Required when *video_path* is None — where to download
            the re-fetched source.
        utility_hint: Utility slug from a prior grid classification at
            confidence > 0.6, if any — sharpens the RESULT cue.

    Returns:
        ClipGenerationResult — see its docstring for ``status`` semantics.
        Never raises for an expected failure; everything is captured into the
        result with structured ``error_codes`` and a WARNING log.
    """
    video_id = lineup.youtube_video_id
    if not video_id:
        # The caller is responsible for not calling this on manual uploads;
        # surface it loudly rather than silently no-op.
        logger.warning(
            "clip_generator: lineup %s has no youtube_video_id — cannot clip",
            lineup.id,
        )
        return ClipGenerationResult(
            status="skipped",
            skip_reason="no_source_video",
        )

    # Cheap exits before any download / Claude spend. The throw-timing call is
    # the clip gate; with no key (or the classifier disabled) we cannot judge
    # the throw, so there is nothing to clip — keep the stills.
    if not settings.enable_classifier:
        return ClipGenerationResult(
            status="skipped", skip_reason="classifier_disabled"
        )
    if not settings.anthropic_api_key:
        return ClipGenerationResult(
            status="skipped", skip_reason="classifier_unavailable:missing_api_key"
        )

    owns_video = video_path is None
    local_video: Optional[Path] = video_path
    try:
        # ---- Acquire the source video -----------------------------------
        source = await acquire_source_video(
            download_video, lineup, video_id, video_path, download_dir,
            log=logger,
            no_download_dir_reasoning="Re-fetch requested but no download_dir provided",
            refetch_failed_reasoning="Video re-fetch failed",
        )
        local_video = source.path
        if source.failure is not None:
            return ClipGenerationResult(
                status="failed",
                error_codes=source.failure.error_codes,
                reasoning=source.failure.reasoning,
            )

        # ---- Two-stage throw localisation -------------------------------
        # Coarse N=12 grid over the throw window, then (when coarse cleared
        # the 0.55 refine gate) a dense N=8 pass at ~0.5s spacing around
        # the coarse-pass release for frame-accurate timing. The
        # orchestrator returns the dense result on success and falls back
        # to coarse on any dense-pass failure — never regresses the
        # pipeline (throw_localizer.py docstring covers the full decision
        # tree). FrameExtractionError on the *coarse* pass re-raises so
        # we surface the same structured failure we always have.
        refined, failure = await localize_throw_or_failure(
            localize_throw_with_refinement, lineup, video_id, local_video,
            chapter_start=chapter_start,
            chapter_end=chapter_end,
            utility_hint=utility_hint,
            log=logger,
        )
        if failure is not None:
            return ClipGenerationResult(
                status="failed",
                error_codes=failure.error_codes,
                reasoning=failure.reasoning,
            )

        timing = refined.timing
        timestamps = refined.frame_timestamps

        # ---- Gate (frozen contract) ------------------------------------
        # Gate order mirrors the frozen contract: not-a-throw → low
        # confidence → no release frame. Low confidence is the more common
        # (and more actionable) root cause, so it is reported ahead of a
        # literally-absent release index.
        gate_skip = throw_gate_skip(timing)
        if gate_skip is not None:
            return ClipGenerationResult(status="skipped", **gate_skip)
        if timing.release_index is None:
            return ClipGenerationResult(
                status="skipped",
                skip_reason="no_release_frame",
                is_lineup_throw=True,
                confidence=timing.confidence,
                reasoning=timing.reasoning,
            )

        # ---- Indices → timestamps → clip bounds ------------------------
        release_ts = timestamps[timing.release_index - 1]
        # result_ts is no longer load-bearing for the clip window (the throw
        # pane is anchored entirely on release_ts) but is still surfaced on
        # the result row for diagnostics and used by the landing-clip path.
        if timing.result_index is not None:
            result_ts = timestamps[timing.result_index - 1]
        else:
            result_ts = release_ts

        # Movement-aware framing: widen the pre-release pad for jump/run/walk
        # throws so the windup is in frame, keyed on the lineup's already-named
        # technique (PR3 footer). Null / standing / Valorant cast → the
        # standing default, identical to the pre-feature window (no regression).
        pre_release_seconds = pre_release_seconds_for_technique(lineup.technique)
        bounds = _compute_clip_bounds(
            release_ts, float(chapter_start), float(chapter_end),
            pre_release_seconds,
        )
        if bounds is None:
            return ClipGenerationResult(
                status="skipped",
                skip_reason="chapter_too_short_for_clip",
                is_lineup_throw=True,
                confidence=timing.confidence,
                reasoning=timing.reasoning,
                release_ts=release_ts,
                result_ts=result_ts,
            )
        clip_start, clip_duration = bounds

        # ---- Cut + encode the muted clip -------------------------------
        clip_bytes, failure = await cut_clip_or_failure(
            cut_clip, lineup, video_id, local_video, clip_start, clip_duration,
            log=logger, reasoning_prefix="ffmpeg clip cut failed",
        )
        if failure is not None:
            return ClipGenerationResult(
                status="failed",
                error_codes=failure.error_codes,
                reasoning=failure.reasoning,
                release_ts=release_ts,
                result_ts=result_ts,
                clip_start=clip_start,
                clip_duration=clip_duration,
            )

        # ---- Upload + persist the bare key -----------------------------
        clip_key = pending_clip_key(video_id, chapter_start)
        failure = await upload_clip_or_failure(
            get_storage, lineup, clip_key, clip_bytes,
            log=logger, reasoning_prefix="MinIO clip upload failed",
        )
        if failure is not None:
            return ClipGenerationResult(
                status="failed",
                error_codes=failure.error_codes,
                reasoning=failure.reasoning,
                release_ts=release_ts,
                result_ts=result_ts,
                clip_start=clip_start,
                clip_duration=clip_duration,
            )

        # ---- Cut + upload the wider trim-editor source (best-effort) ---
        # Failure here keeps the row in the legacy posture (clip_url_original
        # = clip_url, NULL offsets) so the tight clip is still persisted; the
        # widen-source backfill (``python -m app.cli widen-source``) retries
        # later. Done AFTER the tight upload so an aborted ingest (network
        # blip during the tight upload) doesn't leave an orphan wide source
        # for a row that has no served clip.
        wide = await cut_wide_source_with_offsets(
            cut_and_upload_wide_source,
            local_video=local_video,
            video_id=video_id,
            chapter_start=float(chapter_start),
            chapter_end=float(chapter_end),
            source_key=pending_clip_source_key(video_id, chapter_start),
            log=logger,
            lineup_id=lineup.id,
            clip_start=clip_start,
            clip_duration=clip_duration,
        )

        try:
            await lineup_repo.set_clip_url(
                db,
                lineup,
                clip_key,
                source_key=wide.source_key,
                trim_start_s=wide.trim_start_s,
                trim_end_s=wide.trim_end_s,
            )
        except Exception as exc:
            # The objects are uploaded but the column did not commit. The
            # tight key is deterministic and the wide key is too (matches
            # ``pending_clip_source_key``), so a later backfill recomputes the
            # same keys and overwrites the same objects — no orphan, safe to
            # retry.
            logger.warning(
                "clip_generator: clip_url persist failed (object uploaded, "
                "column not committed; backfill is idempotent): lineup=%s "
                "key=%s error=%s",
                lineup.id, clip_key, str(exc),
            )
            return ClipGenerationResult(
                status="failed",
                error_codes=["clip_url_persist_failed"],
                reasoning=f"clip_url commit failed: {storable_exception_text(exc)}",
                release_ts=release_ts,
                result_ts=result_ts,
                clip_start=clip_start,
                clip_duration=clip_duration,
            )

        logger.info(
            "clip_generator: clip generated: lineup=%s video_id=%s key=%s "
            "release_ts=%.2f result_ts=%.2f clip=[%.2f,+%.2fs] "
            "technique=%r pre_release_s=%.2f confidence=%.2f",
            lineup.id, video_id, clip_key, release_ts, result_ts,
            clip_start, clip_duration, lineup.technique, pre_release_seconds,
            timing.confidence or 0.0,
        )
        return ClipGenerationResult(
            status="generated",
            clip_key=clip_key,
            is_lineup_throw=True,
            confidence=timing.confidence,
            reasoning=timing.reasoning,
            release_ts=release_ts,
            result_ts=result_ts,
            clip_start=clip_start,
            clip_duration=clip_duration,
        )
    finally:
        # Only delete the video if THIS call downloaded it. During ingest the
        # orchestrator owns video_path and deletes it once after all chapters.
        if owns_video and local_video is not None:
            discard_refetched_video(local_video, logger)
