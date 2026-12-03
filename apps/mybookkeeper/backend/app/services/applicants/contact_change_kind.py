"""What kind of change a contact detail went through, for its applicant event."""
from __future__ import annotations


def contact_change_kind(old: str | None, new: str | None) -> str | None:
    """``added`` / ``changed`` / ``removed``, or None when ``old`` and ``new`` are the same."""
    if old == new:
        return None
    if old is None:
        return "added"
    if new is None:
        return "removed"
    return "changed"
