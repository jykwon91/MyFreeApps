"""An index as an app's migrations leave it."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class MigratedIndex:
    """What ``op.create_index`` was given: the columns in order, the ``postgresql_where`` text, and ``unique``."""

    columns: tuple[str, ...]
    postgresql_where: str | None
    unique: bool
