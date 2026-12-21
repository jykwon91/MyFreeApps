"""What discovery adapters store when a feed has no value, and who shares a field's meaning.

These are placeholders, not facts: the fit scorer must not be shown them as if
the source had said so.
"""
from __future__ import annotations

PLACEHOLDER_TITLE = "Untitled role"
PLACEHOLDER_COMPANY = "Unknown company"
UNKNOWN_REMOTE_TYPE = "unknown"

# Sources whose ``posted_at`` is really a last-modified time (Greenhouse's ``updated_at``).
LAST_UPDATED_ONLY_SOURCES = frozenset(("greenhouse",))
