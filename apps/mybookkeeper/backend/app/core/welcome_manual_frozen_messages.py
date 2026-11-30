"""What the host's email says when too many wrong codes paused their guide's share link.

``welcome_manual_frozen_email`` fills in the guide's title.
"""
from __future__ import annotations

SUBJECT = "We paused the share link for your guide “{title}”"
BODY = (
    "Too many wrong codes were entered for your guide “{title}”, so we paused "
    "its share link. Make a new link to share it again."
)
HOW_TO = (
    "Open the guide and choose Make a new link, then send your guests the new "
    "link and code. The old link stays closed."
)
CALL_TO_ACTION = "Make a new link"
