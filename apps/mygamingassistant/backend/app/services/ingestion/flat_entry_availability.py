"""Whether a flat (``extract_flat``) playlist/channel entry is a video we can't fetch.

A playlist keeps its private, deleted and members-only entries. In a real
flat dump (yt-dlp 2026.12.06) a private or deleted one has the placeholder
title YouTube shows (``[Private video]``, ``[Deleted video]``), ``availability``
None and no channel or duration; ``availability`` is set only when the page
carries a badge (members-only: ``subscriber_only``). Fetching one always fails,
so the sync skips them instead of counting an error for each.
"""
from __future__ import annotations

from collections.abc import Mapping
from typing import Final

_UNAVAILABLE_TITLES: Final = frozenset({"[Private video]", "[Deleted video]"})
_UNAVAILABLE_AVAILABILITY: Final = frozenset({"private", "needs_auth", "subscriber_only", "premium_only"})


def is_unavailable_flat_entry(entry: Mapping[str, object]) -> bool:
    return entry.get("title") in _UNAVAILABLE_TITLES or entry.get("availability") in _UNAVAILABLE_AVAILABILITY
