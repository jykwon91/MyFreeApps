"""One source sync job, as the API returns it."""
from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel

from app.schemas.game.source_sync_job_status import SourceSyncJobStatus
from app.schemas.game.sync_stats_read import SyncStatsRead


class SourceSyncJobRead(BaseModel):
    id: uuid.UUID
    source_id: uuid.UUID
    status: SourceSyncJobStatus
    stats: SyncStatsRead
    # A short reason, set only when status is "failed".
    error: str | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None
