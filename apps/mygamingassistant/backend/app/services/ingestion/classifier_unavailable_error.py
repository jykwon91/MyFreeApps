"""Raised out of a chapter when the classifier can't work for any chapter (a CONFIG failure)."""
from __future__ import annotations


class ClassifierUnavailableError(Exception):
    """Stops the sync: every other chapter would fail the same way."""

    def __init__(self, error_codes: list[str]) -> None:
        super().__init__(", ".join(error_codes) or "unknown")
        self.error_codes = error_codes
