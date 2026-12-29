"""Ingestion orchestrator — coordinate YouTube fetch + chapter parse + frame extract.

Pipeline per source sync:
  1. List video metadata via yt-dlp (no download yet).
  2. Leave out videos the ledger says are done (``ingestion_ledger``).
  3. For each other video: parse its chapters, drop the ones already done,
     download it, and for each chapter, under a claim (one sync per chapter
     across sources): extract a grid of frames (Strategy A); the classifier
     decides is_lineup and picks stand/aim; upload the two frames to
     pending/{video_id}/{start}-{stand|aim}.png; insert a pending_review row.
     A "not a lineup" chapter makes no row. Then delete the download.
  4. Update last_sync_stats, and last_synced_at if the sync succeeded.

Errors: a failed chapter or video is counted and skipped; listing failures,
an unusable classifier (``sync_preflight``), a missing source, or every new
video failing fail the sync (sync_source). All are logged at ERROR with context. source_sync_job_service
runs sync_source and records each run as a source_sync_job row.
"""
from __future__ import annotations

import logging
import shutil
import uuid
from functools import partial
from pathlib import Path

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.source_sync_job_constants import (
    ERROR_CODE_ALL_VIDEOS_FAILED,
    ERROR_CODE_LIST_FAILED,
    ERROR_CODE_SOURCE_DELETED,
    SOURCE_GONE_ERROR,
)
from app.core.storage import get_storage
from app.models.game.source import Source
from app.repositories.game import source_repo
from app.repositories.game.chapter_claim import ChapterClaim
from app.services.classification.classification_result import ClassificationResult
from app.services.classification.classifier_failure_kind import ClassifierFailureKind
from app.services.classification.grid_classifier import (
    classify_frames_for_lineup_decision,
)
from app.services.ingestion.chapter_lineup_steps import (
    chapter_verdict,
    insert_lineup,
    pending_screenshot_key,
    pick_frame_indices,
    upload_frame,
)
from app.services.ingestion.chapter_post_process_context import (
    ChapterPostProcessContext,
)
from app.services.ingestion.chapter_post_processors import (
    run_chapter_post_processors,
)
from app.services.ingestion import ingestion_ledger, sync_preflight
from app.services.ingestion.chapter_outcome import ChapterOutcome
from app.services.ingestion.classifier_rejection_streak import ClassifierRejectionStreak
from app.services.ingestion.classifier_unavailable_error import ClassifierUnavailableError
from app.services.ingestion.chapter_parser import (
    Chapter,
    filter_lineup_chapters,
    parse_chapters,
)
from app.services.ingestion.frame_extractor import (
    FrameExtractionError,
    extract_frames,
    grid_timestamps,
)
from app.services.ingestion.sync_progress_callback import SyncProgressCallback, ignore_progress
from app.services.ingestion.sync_stats import SyncStats
from app.services.ingestion.sync_stats_recorder import record_sync_stats
from app.services.ingestion.video_outcome import VideoOutcome
from app.services.ingestion.youtube_fetcher import (
    VideoDownloadError,
    VideoMeta,
    YouTubeFetchError,
    download_video,
    fetch_video_detail,
    list_videos,
)

logger = logging.getLogger(__name__)

# Strategy A. The Phase-1 blind +3s/+7s frame-offset heuristic is GONE: a
# single arbitrary frame is exactly the input that left ingestion unable to
# reject junk chapters (see the g-debug-bug diagnosis). Instead we extract a
# grid of evenly-spaced candidate frames across the chapter and let the cheap
# Claude model both (a) decide is_lineup and (b) pick the best stand/aim frame.
#
# N is capped low so token cost stays bounded — a haiku call with 5 PNG frames
# is ≈7-9K image tokens (reference data + system prompt are cache_control'd, so
# billed once per game, not per chapter). _GRID_FRAME_COUNT is the only knob;
# do NOT raise it without re-checking the per-chapter cost note in the PR.
_GRID_FRAME_COUNT = 5

# Pulled off each chapter edge before the grid is spaced, so no candidate ever
# lands on the exact boundary (deterministic fade-in / title-card / black).
_GRID_EDGE_PADDING_SECONDS = 0.5


async def _extract_chapter_frames(
    video_meta: VideoMeta,
    chapter: Chapter,
    video_path: Path,
    source: Source,
) -> list[bytes] | None:
    """Grid of candidate frames strictly inside the chapter; None on failure."""
    start = chapter.start_seconds
    timestamps = grid_timestamps(
        float(start),
        float(chapter.end_seconds),
        _GRID_FRAME_COUNT,
        edge_padding_seconds=_GRID_EDGE_PADDING_SECONDS,
    )

    try:
        frames = await extract_frames(video_path, timestamps)
    except FrameExtractionError as exc:
        logger.error(
            "Frame extraction failed: source_id=%s video_id=%s chapter_start=%d error=%s",
            source.id, video_meta.video_id, start, str(exc),
            exc_info=True,
        )
        return None

    if not frames:
        logger.error(
            "Frame grid empty: source_id=%s video_id=%s chapter_start=%d",
            source.id, video_meta.video_id, start,
        )
        return None
    return frames


async def _classify_chapter(
    db: AsyncSession,
    frames: list[bytes],
    video_meta: VideoMeta,
    chapter: Chapter,
    source: Source,
) -> ClassificationResult | None:
    """Strategy A core: the classifier IS the lineup detector + frame picker.

    Returns None only when the classifier is disabled: the caller keeps the
    chapter and uses the first and last grid frames as stand/aim (still
    strictly inside the chapter, never the boundary). That keeps the
    classifier-disabled test/dev path working without resurrecting the
    discredited +3s/+7s heuristic. A call that raised is a TRANSIENT failure:
    no unjudged row, retried next sync. A database error is re-raised (see
    ``grid_classifier``): the chapter stays claimed until a takeover counts it.
    """
    if not settings.enable_classifier:
        return None

    cfg = source.config_json or {}
    try:
        return await classify_frames_for_lineup_decision(
            db,
            frames=frames,
            chapter_title=chapter.title,
            attribution_author=video_meta.channel_name,
            game_hint=cfg.get("game_hint"),
            map_hint=cfg.get("map_hint"),
            agent_hint=cfg.get("agent_hint"),
        )
    except SQLAlchemyError:
        raise  # an aborted transaction: nothing can be recorded for the chapter
    except Exception as exc:
        logger.error(
            "Grid classifier unexpected error (non-fatal): source_id=%s "
            "video_id=%s chapter_start=%d error=%s",
            source.id, video_meta.video_id, chapter.start_seconds, str(exc),
            exc_info=True,
        )
        return ClassificationResult(
            success=False, error_codes=["unexpected_error"], failure_kind=ClassifierFailureKind.TRANSIENT
        )


def _upload_chapter_frames(
    video_meta: VideoMeta,
    chapter: Chapter,
    source: Source,
    stand_bytes: bytes,
    aim_bytes: bytes,
) -> tuple[str, str] | None:
    """Upload the two chosen frames; the (stand, aim) MinIO keys, None on failure."""
    start = chapter.start_seconds
    stand_key = pending_screenshot_key(video_meta.video_id, start, "stand")
    aim_key = pending_screenshot_key(video_meta.video_id, start, "aim")
    try:
        storage = get_storage()
        upload_frame(storage, stand_key, stand_bytes)
        upload_frame(storage, aim_key, aim_bytes)
    except Exception as exc:
        logger.error(
            "MinIO upload failed: source_id=%s video_id=%s chapter_start=%d error=%s",
            source.id, video_meta.video_id, start, str(exc),
            exc_info=True,
        )
        return None
    return stand_key, aim_key


async def _process_chapter(
    video_meta: VideoMeta,
    chapter: Chapter,
    video_path: Path,
    db: AsyncSession,
    source: Source,
    rejections: ClassifierRejectionStreak,
    claim: ChapterClaim,
) -> ChapterOutcome:
    """Strategy A: grid-extract, let Claude detect+pick, then create the row.

    SKIPPED for a deliberate "not a lineup" skip and UNJUDGED for a failed
    classifier call (successes, not errors); FAILED only on an unexpected
    handled failure (ffmpeg / MinIO / DB).

    A chapter judged not a lineup (or whose classifier call failed) is skipped
    before any DB write or MinIO upload: no pending row is created. That is the
    real "stop junk" mechanism.
    """
    frames = await _extract_chapter_frames(video_meta, chapter, video_path, source)
    if frames is None:
        return ChapterOutcome.FAILED

    result = await _classify_chapter(db, frames, video_meta, chapter, source)
    if result is not None:
        rejections.observe(result, claim)
    verdict = chapter_verdict(result, video_meta, chapter, source) if result is not None else None
    if verdict is not None:
        return verdict

    await ingestion_ledger.renew(db, claim)
    stand_idx, aim_idx = pick_frame_indices(result, len(frames))
    keys = _upload_chapter_frames(
        video_meta, chapter, source, frames[stand_idx], frames[aim_idx]
    )
    if keys is None:
        return ChapterOutcome.FAILED

    lineup = await insert_lineup(db, video_meta, chapter, source, claim, *keys, result)
    if lineup is None:
        return ChapterOutcome.FAILED

    if result is not None:
        logger.info(
            "Classifier success (grid): source_id=%s video_id=%s "
            "chapter_start=%d lineup_id=%s stand_idx=%d aim_idx=%d "
            "confidence=%.2f",
            source.id, video_meta.video_id, chapter.start_seconds, lineup.id,
            stand_idx, aim_idx, result.confidence or 0.0,
        )
        await run_chapter_post_processors(
            ChapterPostProcessContext(
                db=db,
                lineup=lineup,
                chapter=chapter,
                source=source,
                video_meta=video_meta,
                video_path=video_path,
                result=result,
            )
        )

    return ChapterOutcome.LINEUP


async def _process_video(
    video_meta: VideoMeta,
    download_dir: Path,
    db: AsyncSession,
    source: Source,
    stats: SyncStats,
    on_progress: SyncProgressCallback,
    rejections: ClassifierRejectionStreak,
) -> VideoOutcome:
    """Fetch full metadata, parse chapters, download, and create lineup rows.

    FAILED when it could not be fetched or downloaded, or every chapter it
    tried failed (ffmpeg / storage / DB). No lineup chapters, or none left to
    do, is HANDLED, not an error; only a video whose chapters are all done is
    marked complete.
    """
    logger.info(
        "Processing video: source_id=%s video_id=%s title=%r",
        source.id, video_meta.video_id, video_meta.title,
    )

    # list_videos() uses extract_flat, so for playlist/channel sources
    # video_meta has no description/duration/chapters. Fetch the full per-video
    # info dict before parsing — otherwise every video looks chapter-less and
    # the sync produces 0 lineups.
    try:
        video_meta = await fetch_video_detail(video_meta.video_id)
    except YouTubeFetchError as exc:
        logger.error(
            "Video detail fetch failed: source_id=%s video_id=%s error_type=%s message=%s",
            source.id, video_meta.video_id, exc.error_type, str(exc),
        )
        stats.error_count += 1
        stats.errors.append(f"{video_meta.video_id}: detail fetch failed ({exc.error_type})")
        return VideoOutcome.FAILED

    chapters = parse_chapters(
        description=video_meta.description,
        video_duration=video_meta.duration,
        native_chapters=video_meta.chapters or None,
    )

    if not chapters:
        logger.info(
            "No chapters found: source_id=%s video_id=%s — skipping",
            source.id, video_meta.video_id,
        )
        return VideoOutcome.HANDLED

    # Drop structural chapters (intro/outro/"tip N"/subscribe/short) before
    # download + frame extraction + classifier calls — they only produce junk
    # pending lineups and waste a Claude call each. See chapter_parser.
    parsed_count = len(chapters)
    chapters = filter_lineup_chapters(chapters, video_title=video_meta.title)
    dropped = parsed_count - len(chapters)
    if dropped:
        logger.info(
            "Filtered %d/%d non-lineup chapters (intro/outro/tip/short): "
            "source_id=%s video_id=%s",
            dropped, parsed_count, source.id, video_meta.video_id,
        )
    lineup_chapters = chapters
    if lineup_chapters:  # Tracked only once there is something to ingest (see videos_to_skip).
        await ingestion_ledger.start_video(db, video_meta.video_id)
    chapters = await ingestion_ledger.chapters_to_ingest(db, video_meta.video_id, chapters)
    logger.info(
        "Found %d lineup chapters (%d parsed, %d filtered, %d done before): "
        "source_id=%s video_id=%s",
        len(lineup_chapters), parsed_count, dropped, len(lineup_chapters) - len(chapters),
        source.id, video_meta.video_id,
    )
    if not chapters:
        # Every parsed chapter was intro/outro structure, or an earlier sync did them all.
        await ingestion_ledger.complete_if_done(db, video_meta.video_id, lineup_chapters)
        return VideoOutcome.HANDLED

    # Download only now that we know there are chapters worth extracting.
    try:
        video_path = await download_video(video_meta.video_id, download_dir)
    except VideoDownloadError as exc:
        logger.error(
            "Video download failed: source_id=%s video_id=%s error_type=%s message=%s",
            source.id, video_meta.video_id, exc.error_type, str(exc),
        )
        stats.error_count += 1
        stats.errors.append(f"{video_meta.video_id}: download failed ({exc.error_type})")
        return VideoOutcome.FAILED

    chapters_failed = chapters_done = 0
    try:
        # Inside the try: a raising callback (job superseded) still deletes the file.
        await on_progress(stats)
        for chapter_idx, chapter in enumerate(chapters):
            run = await ingestion_ledger.run_claimed(
                db, video_meta.video_id, chapter,
                partial(_process_chapter, video_meta, chapter, video_path, db, source, rejections),
            )
            stats.abandoned_count += run.abandoned
            if run.outcome is ChapterOutcome.FAILED:
                chapters_failed += 1
                stats.error_count += 1
                stats.errors.append(f"{video_meta.video_id}[{chapter_idx}]: chapter processing failed")
            elif run.outcome is not ChapterOutcome.TAKEN:
                chapters_done += 1
                stats.chapter_count += 1
            await on_progress(stats)

        if chapters_done:
            stats.video_count += 1
        await ingestion_ledger.complete_if_done(db, video_meta.video_id, lineup_chapters)

    finally:
        # Always clean up the downloaded file regardless of success/failure.
        try:
            video_path.unlink(missing_ok=True)
        except OSError as exc:
            logger.warning(
                "Failed to delete downloaded video: path=%s error=%s",
                video_path, str(exc),
            )
    return VideoOutcome.FAILED if chapters_failed == len(chapters) else VideoOutcome.HANDLED


async def sync_source(
    source_id: uuid.UUID, db: AsyncSession, *, on_progress: SyncProgressCallback = ignore_progress
) -> SyncStats:
    """Run a full sync (below) downloading into a directory of its own, so no other run, a cancelled one still
    blocked in a download included, shares or deletes its files; removed when the run ends."""
    download_dir = Path(settings.ingestion_download_dir) / uuid.uuid4().hex
    try:
        return await _sync_source(source_id, db, download_dir, on_progress)
    finally:
        shutil.rmtree(download_dir, ignore_errors=True)


async def _sync_source(
    source_id: uuid.UUID, db: AsyncSession, download_dir: Path, on_progress: SyncProgressCallback
) -> SyncStats:
    """``source_sync_job_service`` runs it, for the API's sync button (a FastAPI
    BackgroundTask) and for the scheduler's sync_all_sources.

    Per-video errors are caught and logged; the sync continues past them.
    A yt-dlp error when listing videos is fatal for this sync run, as are
    unusable hints and a missing source; so is every new video failing to
    fetch or download. Those ``fail`` the stats. Entries YouTube lists as
    unavailable (private, deleted, members-only) are skipped, not errors.
    ``on_progress`` is awaited with the running counts after listing, after each
    download, chapter and video; it may raise to stop the sync.

    Returns SyncStats with counts and error summaries.
    """
    stats = SyncStats(source_id=source_id)
    source = await source_repo.get_source(db, source_id)
    if source is None:
        logger.error("sync_source: source not found: source_id=%s", source_id)
        stats.fail(ERROR_CODE_SOURCE_DELETED, SOURCE_GONE_ERROR)
        return stats

    logger.info("sync_source: starting: source_id=%s kind=%s", source.id, source.kind)

    if not await sync_preflight.classifier_ready(
        db,
        source,
        stats,
        classifier_enabled=settings.enable_classifier,
        api_key=settings.anthropic_api_key,
        model=settings.claude_classifier_model,
    ):
        return stats

    # List videos
    try:
        video_metas: list[VideoMeta] = await list_videos(source)
    except YouTubeFetchError as exc:
        logger.error(
            "sync_source: failed to list videos: source_id=%s error_type=%s message=%s",
            source.id, exc.error_type, str(exc),
        )
        stats.errors.append(f"list_videos failed: {exc.error_type}: {exc}")
        stats.error_count += 1
        # Only the error type: yt-dlp's message is an upstream body.
        stats.fail(ERROR_CODE_LIST_FAILED, f"Could not list the source's videos ({exc.error_type}).")
        return stats
    await on_progress(stats)

    if not video_metas:
        logger.info("sync_source: no videos found: source_id=%s", source.id)
        await record_sync_stats(db, source, stats)
        return stats

    # Dedup: leave out the videos the ledger says are done.
    done_ids = await ingestion_ledger.videos_to_skip(db, [m.video_id for m in video_metas])
    unseen = [m for m in video_metas if m.video_id not in done_ids]
    new_videos = [m for m in unseen if not m.unavailable]
    stats.skipped_count = len(unseen) - len(new_videos)

    logger.info(
        "sync_source: %d total videos, %d new, %d unavailable skipped: source_id=%s",
        len(video_metas), len(new_videos), stats.skipped_count, source.id,
    )

    failed_videos = 0
    rejections = ClassifierRejectionStreak()
    try:
        for video_meta in new_videos:
            outcome = await _process_video(video_meta, download_dir, db, source, stats, on_progress, rejections)
            if outcome is VideoOutcome.FAILED:
                failed_videos += 1
            await on_progress(stats)
    except ClassifierUnavailableError as exc:
        await sync_preflight.fail_classifier_unavailable(db, source, stats, exc.error_codes)
        return stats

    if new_videos and failed_videos == len(new_videos):
        # Not one new video got through (extractor or storage broke): a failure.
        stats.fail(
            ERROR_CODE_ALL_VIDEOS_FAILED,
            f"None of the {len(new_videos)} new videos could be processed; see the logs.",
        )

    await record_sync_stats(db, source, stats)

    logger.info(
        "sync_source: complete: source_id=%s videos=%d chapters=%d errors=%d",
        source.id, stats.video_count, stats.chapter_count, stats.error_count,
    )
    return stats
