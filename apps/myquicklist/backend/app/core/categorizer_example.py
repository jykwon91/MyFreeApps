"""One of the owner's corrections, as the categorizer prompt shows it."""
import uuid
from dataclasses import dataclass


@dataclass(frozen=True)
class CategorizerExample:
    text: str
    list_id: uuid.UUID
    list_name: str
