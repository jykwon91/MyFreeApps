"""Applying one accepted rewrite to a resume draft."""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)


def apply_rewrite(
    current_draft: str,
    *,
    target_current_text: str,
    new_text: str,
) -> str:
    """Apply a rewrite to the draft via verbatim substring replacement.

    The critique pass returns ``current_text`` verbatim from the source
    so a plain substring replace is safe AS LONG AS the user hasn't
    edited the draft elsewhere in a way that changed the target. We
    only replace the FIRST occurrence to avoid clobbering structurally
    similar bullets.

    If the substring is not found (rare — shouldn't happen in practice
    since the critique just ran on this exact draft), we append the new
    text to the end of the draft so the user's input isn't silently
    lost. The next critique pass would identify the duplication; this
    is the safer failure mode.
    """
    if not target_current_text:
        return f"{current_draft}\n\n{new_text}".strip()

    if target_current_text in current_draft:
        return current_draft.replace(target_current_text, new_text, 1)

    logger.warning(
        "Rewrite target not found in draft — appending. (target_chars=%d)",
        len(target_current_text),
    )
    return f"{current_draft}\n\n{new_text}".strip()
