"""Raised into a running sync whose job is no longer running (marked stale, then replaced)."""
from __future__ import annotations


class SyncJobSuperseded(Exception):
    """The sync must stop: another sync of the source may already be running."""
