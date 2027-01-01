"""The one attribute of an app's ``User`` the operator seed reads."""
import uuid
from typing import Protocol


class SeededOperator(Protocol):
    """Structural type satisfied by every app's ``User`` model; the seed logs only the id."""

    @property
    def id(self) -> uuid.UUID: ...
