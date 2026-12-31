"""An uploaded image failed a safety check."""
from __future__ import annotations


class ImageRejected(ValueError):
    """Raised when an uploaded image fails any safety check.

    The route handler maps this to HTTP 415 (unsupported media type) or 413
    (payload too large) by inspecting ``reason``.
    """

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason
