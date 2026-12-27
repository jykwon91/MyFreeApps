"""Map an ingested chapter onto the column values of its new ``lineup`` row."""
from __future__ import annotations

from app.schemas.game.lineup_ingest_create import LineupIngestCreate


def ingestion_lineup_fields(
    payload: LineupIngestCreate, suggestions: dict[str, object]
) -> dict[str, object]:
    """A pending_review row: classification left null for review, plus the classifier's suggestions.

    The accepted classification columns (zones, utility, side) stay null until
    the operator accepts in the review queue; ``suggestions`` fill only the
    ``suggested_*`` / anchor / confidence columns.
    """
    return {
        **suggestions,
        "source_id": payload.source_id,
        "title": payload.title,
        "youtube_video_id": payload.youtube_video_id,
        "chapter_start_seconds": payload.chapter_start_seconds,
        "chapter_title": payload.chapter_title,
        "stand_screenshot_url": payload.stand_screenshot_url,
        "aim_screenshot_url": payload.aim_screenshot_url,
        "attribution_url": payload.attribution_url,
        "attribution_author": payload.attribution_author,
        "game_id": payload.game_id,
        "map_id": payload.map_id,
        "target_zone_id": None,
        "stand_zone_id": None,
        "utility_type_id": None,
        "side": None,
        "status": "pending_review",
    }
