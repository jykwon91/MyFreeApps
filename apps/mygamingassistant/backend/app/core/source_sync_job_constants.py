"""Statuses and tuning for a source sync job (``source_sync_job``, migration 0070).

The frontend's ``SourceSyncJobStatus`` union (``frontend/src/types/sourceSyncJobStatus.ts``)
spells the same strings: change both sides together.
"""
from __future__ import annotations

from datetime import timedelta
from typing import Final

STATUS_QUEUED: Final = "queued"
STATUS_RUNNING: Final = "running"
STATUS_SUCCEEDED: Final = "succeeded"
STATUS_FAILED: Final = "failed"

SOURCE_SYNC_JOB_STATUSES: Final[tuple[str, ...]] = (
    STATUS_QUEUED,
    STATUS_RUNNING,
    STATUS_SUCCEEDED,
    STATUS_FAILED,
)
# A source has at most one job in these (partial unique index).
ACTIVE_STATUSES: Final[tuple[str, ...]] = (STATUS_QUEUED, STATUS_RUNNING)

# While a sync runs, its job is touched every HEARTBEAT_INTERVAL (a task beside
# the sync; the long steps run in executors, so the event loop stays free) and
# after every chapter and video. An active job untouched for STALE_AFTER belongs
# to a process that died (restart, crash, OOM). The gap covers the blocking
# classifier and storage calls between heartbeats many times over.
HEARTBEAT_INTERVAL: Final = timedelta(seconds=60)
STALE_AFTER: Final = timedelta(minutes=10)

# Column width of ``source_sync_job.error``; longer reasons are cut to fit.
ERROR_MAX_LENGTH: Final = 300

STALE_JOB_ERROR: Final = "The sync stopped without finishing (the server restarted or crashed)."
SOURCE_GONE_ERROR: Final = "The source was deleted before the sync ran."
CANCELLED_ERROR: Final = "The sync was stopped when the server shut down."
