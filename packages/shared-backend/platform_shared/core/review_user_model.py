"""The columns of an app's ``User`` class the review account queries filter and update."""
import uuid
from typing import Protocol

from sqlalchemy.orm import Mapped


class ReviewUserModel(Protocol):
    """Structural type satisfied by every app's mapped ``User`` class."""

    id: Mapped[uuid.UUID]
    is_superuser: Mapped[bool]
    is_active: Mapped[bool]
