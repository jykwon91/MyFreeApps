"""Which stored saved-search failure reasons are safe to show.

Rows written before fetch failures stored fixed copy can still hold an
adapter's raw text (network errors, URLs, provider bodies). The next fetch
overwrites it; until then, anything that isn't one of the fixed messages
is shown as the generic line.
"""
from __future__ import annotations

import re

from app.core.discovery_refresh_messages import (
    DISCOVERY_FETCH_FAILED_DETAIL,
    DISCOVERY_UPSTREAM_UNAVAILABLE_DETAIL,
)
from app.core.discovery_source_failure_messages import (
    DISCOVERY_PARTIAL_SAVE_MESSAGE_TEMPLATE,
    DISCOVERY_SAVE_FAILED_MESSAGE,
    GREENHOUSE_BOARD_NOT_FOUND_MESSAGE,
    JSEARCH_MONTHLY_QUOTA_MESSAGE,
    JSEARCH_REJECTED_MESSAGE_TEMPLATE,
    JSEARCH_THROTTLED_MESSAGE_TEMPLATE,
    LEVER_COMPANY_NOT_FOUND_MESSAGE,
    SAVED_SEARCH_MISSING_QUERY_MESSAGE,
    SAVED_SEARCH_SERVICE_NOT_SET_UP_MESSAGE,
)

_FIXED_MESSAGES: frozenset[str] = frozenset({
    DISCOVERY_FETCH_FAILED_DETAIL,
    DISCOVERY_UPSTREAM_UNAVAILABLE_DETAIL,
    DISCOVERY_SAVE_FAILED_MESSAGE,
    GREENHOUSE_BOARD_NOT_FOUND_MESSAGE,
    JSEARCH_MONTHLY_QUOTA_MESSAGE,
    LEVER_COMPANY_NOT_FOUND_MESSAGE,
    SAVED_SEARCH_MISSING_QUERY_MESSAGE,
    SAVED_SEARCH_SERVICE_NOT_SET_UP_MESSAGE,
})

# Fixed copy around one number, keyed by the template's placeholder.
_NUMBERED_MESSAGE_RES: tuple[re.Pattern[str], ...] = tuple(
    re.compile(re.escape(template).replace(re.escape(placeholder), r"\d+"))
    for template, placeholder in (
        (JSEARCH_THROTTLED_MESSAGE_TEMPLATE, "{seconds}"),
        (JSEARCH_REJECTED_MESSAGE_TEMPLATE, "{status}"),
        (DISCOVERY_PARTIAL_SAVE_MESSAGE_TEMPLATE, "{failed}"),
    )
)


def displayable_failure_message(stored: str | None) -> str | None:
    """``stored`` if it is fixed copy, the generic line for any other text."""
    if stored is None or stored in _FIXED_MESSAGES or any(p.fullmatch(stored) for p in _NUMBERED_MESSAGE_RES):
        return stored
    return DISCOVERY_FETCH_FAILED_DETAIL
