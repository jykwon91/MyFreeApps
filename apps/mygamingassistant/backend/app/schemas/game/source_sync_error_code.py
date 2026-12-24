"""Why a failed source sync job failed: ``SOURCE_SYNC_ERROR_CODES`` as a type."""
from __future__ import annotations

from typing import Literal, TypeAlias

SourceSyncErrorCode: TypeAlias = Literal[
    "scope_invalid",
    "source_deleted",
    "list_failed",
    "all_videos_failed",
    "classifier_unavailable",
    "stale",
    "cancelled",
    "unexpected",
]
