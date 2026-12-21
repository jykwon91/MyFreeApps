"""The pure and database steps of ingesting one chapter.

Split out of :mod:`ingestion_orchestrator`, which keeps the steps that reach
outside (ffmpeg, the classifier, MinIO) and the order they run in.
"""
from __future__ import annotations

import logging
from io import BytesIO

from platform_shared.core.storage import StorageClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.lineup import Lineup
from app.models.game.source import Source
from app.repositories.game import lineup_repo
from app.repositories.game.lineup_repo import write_classifier_suggestions
from app.schemas.game.lineup_schemas import LineupIngestCreate
from app.services.classification.classification_result import ClassificationResult
from app.services.game import lineup_service
from app.services.ingestion.chapter_parser import Chapter
from app.services.ingestion.youtube_fetcher import VideoMeta

logger = logging.getLogger(__name__)

# Chapters the classifier judged a lineup but with confidence at/below this are
# treated as junk and skipped — a weak "maybe" is not worth a review-queue row.
_MIN_LINEUP_CONFIDENCE = 0.15


def pending_screenshot_key(video_id: str, start_seconds: int, slot: str) -> str:
    """MinIO key for a pending (unclassified) lineup screenshot.

    Format: pending/{video_id}/{start_seconds}-{slot}.png
    Slot: "stand" or "aim"
    """
    return f"pending/{video_id}/{start_seconds}-{slot}.png"


def upload_frame(storage: StorageClient, key: str, png_bytes: bytes) -> None:
    """Upload PNG bytes to MinIO.

    Uses the internal client directly since these are server-side uploads
    (not presigned PUTs). The object is written with content-type image/png.
    """
    client = storage._client if hasattr(storage, "_client") else storage
    client.put_object(
        storage.bucket,
        key,
        data=BytesIO(png_bytes),
        length=len(png_bytes),
        content_type="image/png",
    )


def classifier_suggestion_fields(result: ClassificationResult) -> dict[str, object]:
    """Map a ClassificationResult onto the lineup writeback dict.

    Same field set the legacy single-image path wrote via the repo, so the
    review UI sees identical columns regardless of which path classified it.
    """
    return {
        "aim_anchor_x": result.aim_anchor_x,
        "aim_anchor_y": result.aim_anchor_y,
        "suggested_game_id": result.suggested_game_id,
        "suggested_map_id": result.suggested_map_id,
        "suggested_target_zone_id": result.suggested_target_zone_id,
        "suggested_stand_zone_id": result.suggested_stand_zone_id,
        "suggested_side": result.suggested_side,
        "suggested_utility_type_id": result.suggested_utility_type_id,
        "classification_confidence": result.confidence,
        "classification_reasoning": result.reasoning,
    }


def should_skip_chapter(
    result: ClassificationResult,
    video_meta: VideoMeta,
    chapter: Chapter,
    source: Source,
) -> bool:
    """True when the verdict means no row: a failed call, or not (confidently) a lineup.

    Skipping is a handled success for the caller, never an error. Dedup is keyed
    by ``youtube_video_id`` (whole video), so skipping a chapter does not break
    re-sync dedup.
    """
    start = chapter.start_seconds
    if not result.success:
        # A failed classifier *call* (API/parse) — we cannot judge the chapter.
        # Skip it rather than create an unjudged junk row; the whole point of
        # Strategy A is to not ingest unverifiable frames.
        logger.warning(
            "Grid classifier call failed (non-fatal, skipping chapter): "
            "source_id=%s video_id=%s chapter_start=%d error_codes=%s",
            source.id, video_meta.video_id, start, result.error_codes,
        )
        return True

    if not result.is_lineup or (
        result.confidence is not None
        and result.confidence <= _MIN_LINEUP_CONFIDENCE
    ):
        logger.info(
            "Chapter judged NOT a lineup — skipping (no row created): "
            "source_id=%s video_id=%s chapter_start=%d is_lineup=%s "
            "confidence=%.2f title=%r",
            source.id, video_meta.video_id, start, result.is_lineup,
            result.confidence or 0.0, chapter.title,
        )
        return True
    return False


def pick_frame_indices(
    result: ClassificationResult | None, frame_count: int
) -> tuple[int, int]:
    """0-based (stand, aim) frame indices.

    Claude's 1-based picks, falling back to first/last when it omitted one
    (validation already nulled out-of-range values). With no verdict, first/last.
    """
    if result is None:
        return 0, frame_count - 1
    stand_idx = (result.best_stand_index or 1) - 1
    aim_idx = (result.best_aim_index or frame_count) - 1
    return (
        max(0, min(stand_idx, frame_count - 1)),
        max(0, min(aim_idx, frame_count - 1)),
    )


async def insert_lineup(
    db: AsyncSession,
    video_meta: VideoMeta,
    chapter: Chapter,
    source: Source,
    stand_key: str,
    aim_key: str,
    result: ClassificationResult | None,
) -> Lineup | None:
    """Create the pending_review row, with the classifier suggestions if any.

    The commit boundary (with rollback-on-failure) is owned by the repo layer
    per PR #687 — the orchestrator never calls db.commit()/db.rollback()
    directly. None when the insert failed.
    """
    payload = LineupIngestCreate(
        source_id=source.id,
        title=chapter.title,
        youtube_video_id=video_meta.video_id,
        chapter_start_seconds=chapter.start_seconds,
        chapter_title=chapter.title,
        stand_screenshot_url=stand_key,
        aim_screenshot_url=aim_key,
        attribution_url=video_meta.url,
        attribution_author=video_meta.channel_name,
    )

    try:
        lineup = await lineup_service.create_from_ingestion(db, payload)
        if result is not None:
            await write_classifier_suggestions(
                db, lineup, classifier_suggestion_fields(result)
            )
        await lineup_repo.commit_classifier_run(db)
    except Exception as exc:
        # commit_classifier_run already rolled back on a commit failure;
        # create_from_ingestion rolls back on its own failure. This catch is
        # the structured-logging seam — the diagnostic context (source/video/
        # chapter + exc_info) must survive, so keep it.
        logger.error(
            "DB insert failed: source_id=%s video_id=%s chapter_start=%d error=%s",
            source.id, video_meta.video_id, chapter.start_seconds, str(exc),
            exc_info=True,
        )
        return None
    return lineup
