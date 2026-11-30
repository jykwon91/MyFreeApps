"""What the host's email says when guessing froze their guide's share link.

``welcome_manual_frozen_email`` fills in the guide's title.
"""
from __future__ import annotations

SUBJECT = "We paused the share link for your guide “{title}”"
BODY = (
    "Someone has been guessing the code for your guide “{title}”. "
    "We paused it to keep it safe. Make a new link to share it again."
)
HOW_TO = (
    "Open the guide, stop sharing it (Revoke link), then create a share link "
    "again. Send your guests the new link and code."
)
CALL_TO_ACTION = "Make a new link"
