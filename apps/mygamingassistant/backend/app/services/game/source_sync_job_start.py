"""What asking for a source sync returned: the job, and whether this call queued it."""
from __future__ import annotations

from dataclasses import dataclass

from app.models.game.source_sync_job import SourceSyncJob


@dataclass(frozen=True)
class SourceSyncJobStart:
    job: SourceSyncJob
    # False when the source already had a queued/running job, which is returned
    # instead of starting a second sync.
    created: bool
