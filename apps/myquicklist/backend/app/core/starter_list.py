"""One list every account starts with."""
from dataclasses import dataclass

from app.core.list_kind import ListKind


@dataclass(frozen=True)
class StarterList:
    name: str
    kind: ListKind
    description: str
    sort_order: int
    is_system: bool = False
