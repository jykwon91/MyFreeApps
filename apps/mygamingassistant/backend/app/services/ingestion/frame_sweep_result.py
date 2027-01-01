"""What one sweep of an abandoned chapter's leftover storage objects found and did."""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class FrameSweepResult:
    chapters: int = 0
    keys: list[str] = field(default_factory=list)
    deleted: int = 0
    failed: list[str] = field(default_factory=list)
    dry_run: bool = True

    def summary(self) -> str:
        if self.dry_run:
            return f"Dry run, nothing deleted: {len(self.keys)} object(s) of {self.chapters} abandoned chapter(s) would be deleted."
        return (
            f"Deleted {self.deleted} object(s) of {self.chapters} abandoned chapter(s); "
            f"{len(self.failed)} could not be deleted."
        )
