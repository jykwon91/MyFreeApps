"""One list the categorizer may choose, as its prompt shows it."""
import uuid
from dataclasses import dataclass

from app.core.list_kind import ListKind


@dataclass(frozen=True)
class CategorizerListOption:
    id: uuid.UUID
    name: str
    kind: ListKind
    description: str
    is_system: bool
