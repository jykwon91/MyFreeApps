"""What ``POST /errors`` needs to know about the signed-in user, whatever the app's user model."""
from __future__ import annotations

import uuid
from typing import Protocol


class ClientErrorReporter(Protocol):
    @property
    def id(self) -> uuid.UUID: ...
