"""One CHECK constraint on which a model and its migrated database disagree."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CheckDriftFinding:
    """``database`` is None when the migrated database has no CHECK of that name on the table."""

    table: str
    constraint: str
    model: str
    database: str | None

    @property
    def key(self) -> tuple[str, str]:
        return (self.table, self.constraint)

    def describe(self) -> str:
        return (
            f"{self.table}.{self.constraint}: model has {self.model!r}, "
            f"migrated database has {self.database!r}"
        )
