"""Source row (+ its newest sync job) → API schema."""
from __future__ import annotations

from app.models.game.source import Source
from app.models.game.source_sync_job import SourceSyncJob
from app.schemas.game.source_schemas import SourceRead
from app.services.game.source_sync_job_mapper import source_sync_job_to_read


def source_to_read(source: Source, latest_job: SourceSyncJob | None) -> SourceRead:
    config = source.config_json or {}
    return SourceRead(
        id=source.id,
        kind=source.kind,
        config_json=source.config_json,
        # Lift the classification scope out of config_json so the operator can
        # see it directly (set at create time, validated in source_service).
        game_hint=config.get("game_hint"),
        map_hint=config.get("map_hint"),
        last_synced_at=source.last_synced_at.isoformat() if source.last_synced_at else None,
        created_at=source.created_at.isoformat() if source.created_at else "",
        latest_sync_job=source_sync_job_to_read(latest_job) if latest_job else None,
    )
