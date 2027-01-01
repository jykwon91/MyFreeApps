"""What one media sweep removed."""
from dataclasses import dataclass


@dataclass(frozen=True)
class MediaSweepResult:
    stale_rows: int
    orphan_objects: int
