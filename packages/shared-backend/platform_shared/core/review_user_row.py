"""The attributes of an app's ``User`` the review commands read."""
import uuid
from typing import Protocol


class ReviewUserRow(Protocol):
    """Structural type satisfied by every app's ``User`` model instance."""

    @property
    def id(self) -> uuid.UUID: ...

    @property
    def is_superuser(self) -> bool: ...

    @property
    def is_active(self) -> bool: ...
