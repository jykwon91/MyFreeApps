"""One CHECK constraint on which a model and its migrated database disagree."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CheckDriftFinding:
    """``database`` is None when the migrated database has no CHECK of that name on the table; ``model`` is None
    when the models declare none (a CHECK only a migration added, and no allowance says why). ``note`` replaces
    the message for a database-only allowance that no longer holds."""

    table: str
    constraint: str
    model: str | None
    database: str | None
    note: str | None = None

    @property
    def key(self) -> tuple[str, str]:
        return (self.table, self.constraint)

    def describe(self) -> str:
        if self.note is not None:
            return f"{self.table}.{self.constraint}: {self.note}"
        if self.model is None:
            return (
                f"{self.table}.{self.constraint}: migrated database has {self.database!r}, "
                "the models declare no such CHECK (declare it on the model, or list it with a reason)"
            )
        return (
            f"{self.table}.{self.constraint}: model has {self.model!r}, "
            f"migrated database has {self.database!r}"
        )
