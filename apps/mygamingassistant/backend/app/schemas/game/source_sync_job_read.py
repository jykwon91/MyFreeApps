"""One source sync job, as the API returns it."""
from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel

from app.schemas.game.source_sync_error_code import SourceSyncErrorCode
from app.schemas.game.source_sync_job_status import SourceSyncJobStatus
from app.schemas.game.sync_stats_read import SyncStatsRead


class SourceSyncJobRead(BaseModel):
    id: uuid.UUID
    source_id: uuid.UUID
    status: SourceSyncJobStatus
    stats: SyncStatsRead
    # Both set only when status is "failed": a stable code to route on, and a
    # short reason to show.
    error_code: SourceSyncErrorCode | None
    error: str | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None
    # When the job last changed or reported progress (its heartbeat).
    last_activity_at: datetime
