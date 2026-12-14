"""What Claude is told when drafting a message, and what it may answer."""
from __future__ import annotations

import json
import re
from typing import Any

from app.core.enums import OutreachDraftKind
from app.core.person_limits import (
    CONNECTION_NOTE_MAX_LEN,
    FOLLOW_UP_MAX_LEN,
    FOLLOW_UP_TARGET_LEN,
)

# The start of a posting says what the role is; the rest is mostly boilerplate.
JOB_DESCRIPTION_MAX_CHARS = 3000

_LINK = re.compile(r"https?://|www\.|linkedin\.com|lnkd\.in", re.IGNORECASE)


def draft_limit(kind: str) -> int:
    if kind == OutreachDraftKind.CONNECTION_NOTE:
        return CONNECTION_NOTE_MAX_LEN
    return FOLLOW_UP_TARGET_LEN


def build_user_content(
    *, kind: str, recipient: dict[str, Any], role: dict[str, Any] | None, sender: dict[str, Any],
) -> str:
    """One JSON object, so nothing inside a field can pass for a new section of the prompt."""
    return json.dumps(
        {
            "kind": kind,
            "max_characters": draft_limit(kind),
            "recipient": recipient,
            "role": role,
            "sender": sender,
        },
        ensure_ascii=False,
        indent=2,
    )


def read_draft(reply: Any, kind: str) -> tuple[str | None, str | None]:
    """``(text, None)`` for a usable reply, else ``(None, what to fix)``.

    The problem is sent back to Claude and logged, so it never quotes the reply.
    """
    text = reply.get("text") if isinstance(reply, dict) else None
    if not isinstance(text, str) or not text.strip():
        return None, 'Reply with JSON only: {"text": "<the message>"}.'
    text = text.strip()
    if _LINK.search(text):
        return None, "The message contained a link. Write it with no links or web addresses."
    cap = CONNECTION_NOTE_MAX_LEN if kind == OutreachDraftKind.CONNECTION_NOTE else FOLLOW_UP_MAX_LEN
    if len(text) > cap:
        return None, (
            f"The message was {len(text)} characters, over the limit of {cap}. Write a shorter one."
        )
    return text, None
