"""Statuses and tuning for a source sync job (``source_sync_job``, migration 0070).

The frontend's ``SourceSyncJobStatus`` union (``frontend/src/types/sourceSyncJobStatus.ts``)
and ``SourceSyncErrorCode`` union (``frontend/src/types/sourceSyncErrorCode.ts``)
spell the same strings: change both sides together.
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
# A job in these has ended: finished_at is set.
FINISHED_STATUSES: Final[tuple[str, ...]] = (STATUS_SUCCEEDED, STATUS_FAILED)

# While a sync runs, its job is touched every HEARTBEAT_INTERVAL (a task beside
# the sync; the long steps run in executors, so the event loop stays free) and
# after every chapter and video. An active job untouched for STALE_AFTER belongs
# to a process that died (restart, crash, OOM). The gap covers the blocking
# classifier and storage calls between heartbeats many times over.
HEARTBEAT_INTERVAL: Final = timedelta(seconds=60)
STALE_AFTER: Final = timedelta(minutes=10)
# A sync stuck in one blocking step (a download, an ffmpeg merge) still has a live
# heartbeat. Once it has gone MAX_QUIET without a progress point (counted from its
# last one, so a long sync that keeps moving is never cut off) the heartbeat stops
# touching the job (and starts again if a progress point lands): it goes stale
# STALE_AFTER later and frees its source.
MAX_QUIET: Final = timedelta(hours=3)

# A finished job older than this is deleted by the daily purge, except each source's newest
# (the source list shows it). A source syncs a few times a day, so the table only grows.
JOB_RETENTION: Final = timedelta(days=90)
PURGE_INTERVAL_HOURS: Final = 24

# Column width of ``source_sync_job.error``; longer reasons are cut to fit.
ERROR_MAX_LENGTH: Final = 300

# Column width of ``source_sync_job.error_code``.
ERROR_CODE_MAX_LENGTH: Final = 40

# Why a failed job failed, as a stable code the frontend routes on (copy and
# the action it offers); ``error`` holds the human-readable detail. The
# frontend's ``SourceSyncErrorCode`` union spells the same strings.
ERROR_CODE_SCOPE_INVALID: Final = "scope_invalid"
ERROR_CODE_SOURCE_DELETED: Final = "source_deleted"
ERROR_CODE_LIST_FAILED: Final = "list_failed"
ERROR_CODE_ALL_VIDEOS_FAILED: Final = "all_videos_failed"
# The classifier can't work at all (no API key, rejected key, billing, model
# gone): every chapter would fail, so the sync stops (migration 0071).
ERROR_CODE_CLASSIFIER_UNAVAILABLE: Final = "classifier_unavailable"
ERROR_CODE_STALE: Final = "stale"
ERROR_CODE_CANCELLED: Final = "cancelled"
ERROR_CODE_UNEXPECTED: Final = "unexpected"

SOURCE_SYNC_ERROR_CODES: Final[tuple[str, ...]] = (
    ERROR_CODE_SCOPE_INVALID,
    ERROR_CODE_SOURCE_DELETED,
    ERROR_CODE_LIST_FAILED,
    ERROR_CODE_ALL_VIDEOS_FAILED,
    ERROR_CODE_CLASSIFIER_UNAVAILABLE,
    ERROR_CODE_STALE,
    ERROR_CODE_CANCELLED,
    ERROR_CODE_UNEXPECTED,
)

STALE_JOB_ERROR: Final = "The sync stopped without finishing (the server restarted or crashed)."
SOURCE_GONE_ERROR: Final = "The source was deleted before the sync ran."
CANCELLED_ERROR: Final = "The sync was stopped when the server shut down."
OPERATOR_CANCELLED_ERROR: Final = "The sync was cancelled by an operator."
