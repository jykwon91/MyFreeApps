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
from app.repositories.game import ingestion_ledger_repo
from app.repositories.game.chapter_claim import ChapterClaim
from app.repositories.game.chapter_claim_lost_error import ChapterClaimLostError
from app.schemas.game.lineup_ingest_create import LineupIngestCreate
from app.services.classification.classification_result import ClassificationResult
from app.services.classification.classifier_failure_kind import ClassifierFailureKind
from app.services.game.ingestion_lineup_mapper import ingestion_lineup_fields
from app.services.ingestion.chapter_outcome import ChapterOutcome
from app.services.ingestion.classifier_unavailable_error import ClassifierUnavailableError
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
        "classification_error_codes": list(result.error_codes),
    }


def chapter_verdict(
    result: ClassificationResult,
    video_meta: VideoMeta,
    chapter: Chapter,
    source: Source,
) -> ChapterOutcome | None:
    """What the classifier's answer means for the chapter; None when it is a lineup to keep.

    A failed call makes no row (Strategy A never ingests unverifiable frames)
    and is routed on its ``failure_kind``: UNJUDGED for a passing failure
    (retried freely), UNCLASSIFIABLE for one this chapter caused (retried,
    attempts counted), and ``ClassifierUnavailableError`` for a config fault
    that stops the sync. SKIPPED when it is not (confidently) a lineup, which
    is final. UNJUDGED, UNCLASSIFIABLE and SKIPPED are handled successes for
    the caller, never errors.
    """
    start = chapter.start_seconds
    if not result.success:
        kind = result.failure_kind or ClassifierFailureKind.CHAPTER
        logger.warning(
            "Grid classifier call failed (chapter left for the next sync): "
            "source_id=%s video_id=%s chapter_start=%d failure_kind=%s error_codes=%s",
            source.id, video_meta.video_id, start, kind.value, result.error_codes,
        )
        if kind is ClassifierFailureKind.CONFIG:
            raise ClassifierUnavailableError(result.error_codes)
        if kind is ClassifierFailureKind.TRANSIENT:
            return ChapterOutcome.UNJUDGED
        return ChapterOutcome.UNCLASSIFIABLE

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
        return ChapterOutcome.SKIPPED
    return None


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
    claim: ChapterClaim,
    stand_key: str,
    aim_key: str,
    result: ClassificationResult | None,
) -> Lineup | None:
    """Create the pending_review row, with the classifier suggestions if any.

    One transaction with finishing the chapter's claim (the repo owns the
    commit and the rollback), so the chapter can't end up with a lineup and an
    open claim another sync would take over. None when the insert failed;
    ``ChapterClaimLostError`` goes up when another sync took the claim over.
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
    suggestions = classifier_suggestion_fields(result) if result is not None else {}

    try:
        return await ingestion_ledger_repo.record_lineup(
            db, claim, ingestion_lineup_fields(payload, suggestions)
        )
    except ChapterClaimLostError:
        raise
    except Exception as exc:
        # The structured-logging seam: the diagnostic context (source/video/
        # chapter + exc_info) must survive, so keep it.
        logger.error(
            "DB insert failed: source_id=%s video_id=%s chapter_start=%d error=%s",
            source.id, video_meta.video_id, chapter.start_seconds, str(exc),
            exc_info=True,
        )
        return None
