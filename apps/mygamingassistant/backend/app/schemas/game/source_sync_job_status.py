"""The statuses a source sync job can be in, as a type (values: ``source_sync_job_constants``)."""
from __future__ import annotations

from typing import Literal, TypeAlias

SourceSyncJobStatus: TypeAlias = Literal["queued", "running", "succeeded", "failed"]
