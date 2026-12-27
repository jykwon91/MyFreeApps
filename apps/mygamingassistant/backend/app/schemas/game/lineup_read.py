from __future__ import annotations

import uuid
from typing import Optional

from pydantic import BaseModel, Field, computed_field

from app.schemas.game.lineup_schema_utils import has_polygon
from app.schemas.game.utility_type_read import UtilityTypeRead
from app.schemas.game.zone_read import ZoneRead
from app.services.game.polygon import polygon_centroid


class LineupRead(BaseModel):
    id: uuid.UUID
    # game_id / map_id are NULL on pending_review lineups — populated only
    # when the operator accepts (CHECK enforces non-null at status='accepted').
    # The review queue serializes pre-accept rows, so these must be optional.
    game_id: Optional[uuid.UUID] = None
    map_id: Optional[uuid.UUID] = None
    # Classification fields — nullable for pending_review lineups
    target_zone_id: Optional[uuid.UUID] = None
    stand_zone_id: Optional[uuid.UUID] = None
    side: Optional[str] = None
    utility_type_id: Optional[uuid.UUID] = None
    title: str
    notes: Optional[str] = None
    stand_screenshot_url: Optional[str] = None
    aim_screenshot_url: Optional[str] = None
    # LANDING pane poster still — counterpart to stand/aim_screenshot_url
    # above. Presigned alongside them in lineup_service._build_read. NULL
    # until the poster extractor / recut backfill populates it; UI falls back
    # to the existing "Lands in: <zone>" text / live-video pane.
    landing_screenshot_url: Optional[str] = None
    clip_url: Optional[str] = None
    # Operator-only mirror of the pre-trim source clip + the current trim
    # window inside it. Set by ``_build_admin_read`` (auth_router paths only).
    # Public paths leave these None so the original — which may contain frames
    # the operator deliberately trimmed to keep private — never leaks. Drives
    # the per-pane trim editor's slider bound + thumb pre-fill on the frontend.
    # See pane_trim_service for the cut-from-original model (PR4).
    clip_url_original: Optional[str] = None
    clip_trim_start_s: Optional[float] = None
    clip_trim_end_s: Optional[float] = None
    # Where ``clip_url_original`` starts in the SOURCE-VIDEO timeline (seconds).
    # Set by :func:`_build_admin_read` only — public reads strip this for the
    # same reason originals + offsets are stripped. Computed as
    # ``max(0, chapter_start_seconds - settings.clip_source_pre_seconds)`` so
    # the frontend trim editor can render correct in-video timestamps as the
    # operator drags the slider (without this, the readout drifts by
    # ``clip_source_pre_seconds`` because the slider's offset=0 is the start
    # of the WIDER source, not the chapter start). NULL when the wider source
    # doesn't exist (legacy tight==wide rows) or the chapter anchor is missing
    # — the trim editor falls back to seconds-into-source in those cases.
    clip_source_start_in_video_s: Optional[float] = None
    # PR5 landing-clip key; presigned to a 24h GET URL at read time in
    # lineup_service._build_read alongside the other MinIO keys.
    landing_clip_url: Optional[str] = None
    landing_clip_url_original: Optional[str] = None
    landing_clip_trim_start_s: Optional[float] = None
    landing_clip_trim_end_s: Optional[float] = None
    # Same shape as ``clip_source_start_in_video_s`` above but for the landing
    # pane's wider source.
    landing_clip_source_start_in_video_s: Optional[float] = None
    # PR6 stand/aim micro-clip keys; presigned alongside clip_url +
    # landing_clip_url in _build_read. NULL until the generator (ingest path)
    # or backfill CLI populates them — UI gracefully degrades to the existing
    # stand_screenshot_url / aim_screenshot_url stills.
    stand_clip_url: Optional[str] = None
    aim_clip_url: Optional[str] = None
    # Operator-only single-offset companions for the STAND/AIM shift-window
    # editor. Each is the seconds-from-start where the corresponding 1s served
    # micro-clip begins inside the SHARED wider source clip_url_original. The
    # micro-clip width is fixed (no *_end_s pair). Set by ``_build_admin_read``
    # only — public reads strip these for the same reason trim offsets are
    # stripped (the wider source may carry frames the operator deliberately
    # narrowed away). NULL on legacy rows that predate the migration; the
    # shift overlay opens the slider at offset=0 in that case.
    stand_clip_offset_s: Optional[float] = None
    aim_clip_offset_s: Optional[float] = None
    aim_anchor_x: Optional[float] = None
    aim_anchor_y: Optional[float] = None
    # Minimap anchor positions — raw values from the DB. May be NULL; use the
    # computed effective_* fields below to render pins (they fall back to the
    # zone polygon centroid when the explicit anchor isn't set).
    stand_anchor_x: Optional[float] = None
    stand_anchor_y: Optional[float] = None
    target_anchor_x: Optional[float] = None
    target_anchor_y: Optional[float] = None
    setup_seconds: Optional[int] = None
    # PR3 compact throw-technique phrase — plain display text, NOT a MinIO
    # key, so it is NOT presigned in _build_read (unlike clip_url). Null for
    # manual uploads / pre-PR3 rows / low-confidence skips.
    technique: Optional[str] = None
    attribution_url: Optional[str] = None
    attribution_author: Optional[str] = None
    status: str
    # YouTube ingestion metadata
    youtube_video_id: Optional[str] = None
    chapter_start_seconds: Optional[int] = None
    chapter_title: Optional[str] = None

    # Classifier suggestions (PR 5) — set by auto-classification, edited/accepted
    # by the operator in the review queue.
    suggested_game_id: Optional[uuid.UUID] = None
    suggested_map_id: Optional[uuid.UUID] = None
    suggested_target_zone_id: Optional[uuid.UUID] = None
    suggested_stand_zone_id: Optional[uuid.UUID] = None
    suggested_side: Optional[str] = None
    suggested_utility_type_id: Optional[uuid.UUID] = None
    classification_confidence: Optional[float] = None
    classification_reasoning: Optional[str] = None
    classification_error_codes: list[str] = Field(default_factory=list)

    # Expanded relations (populated when available)
    target_zone: Optional[ZoneRead] = None
    stand_zone: Optional[ZoneRead] = None
    utility_type: Optional[UtilityTypeRead] = None

    model_config = {"from_attributes": True}

    @computed_field  # type: ignore[misc]
    @property
    def effective_stand_x(self) -> Optional[float]:
        """Minimap x for the stand pin: explicit anchor or stand_zone centroid.

        Returns None when there is neither an explicit anchor nor a zone with
        a non-empty polygon. We deliberately do NOT fall back to the
        polygon_centroid([]) → (0.5, 0.5) map-centre sentinel: a fabricated
        dead-centre coordinate is indistinguishable from a real one on the
        map, so it renders a misleading pin instead of signalling "position
        unknown — calibrate this zone / pin this lineup". The frontend skips
        null pins (see MapLineupPins).
        """
        if self.stand_anchor_x is not None:
            return self.stand_anchor_x
        if has_polygon(self.stand_zone):
            return polygon_centroid(self.stand_zone.polygon_points)[0]
        return None

    @computed_field  # type: ignore[misc]
    @property
    def effective_stand_y(self) -> Optional[float]:
        if self.stand_anchor_y is not None:
            return self.stand_anchor_y
        if has_polygon(self.stand_zone):
            return polygon_centroid(self.stand_zone.polygon_points)[1]
        return None

    @computed_field  # type: ignore[misc]
    @property
    def effective_target_x(self) -> Optional[float]:
        """Minimap x for the target pin: explicit anchor or target_zone centroid.

        Returns None when neither an explicit anchor nor a non-empty polygon
        is available — see ``effective_stand_x`` for the rationale.
        """
        if self.target_anchor_x is not None:
            return self.target_anchor_x
        if has_polygon(self.target_zone):
            return polygon_centroid(self.target_zone.polygon_points)[0]
        return None

    @computed_field  # type: ignore[misc]
    @property
    def effective_target_y(self) -> Optional[float]:
        if self.target_anchor_y is not None:
            return self.target_anchor_y
        if has_polygon(self.target_zone):
            return polygon_centroid(self.target_zone.polygon_points)[1]
        return None
