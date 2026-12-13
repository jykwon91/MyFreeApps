"""Choose what a saved search stores as the reason its fetch failed.

Adapter exceptions carry provider and library text, so the stored reason is
fixed copy picked by the exception's class. ``JSearchQuotaError`` is the one
exception whose message is written for the user; it is stored as-is so the
row matches the 429 reply the refresh route sends with the same text.
"""
from __future__ import annotations

from app.core.discovery_refresh_messages import (
    DISCOVERY_FETCH_FAILED_DETAIL,
    DISCOVERY_UPSTREAM_UNAVAILABLE_DETAIL,
)
from app.core.discovery_source_failure_messages import (
    DISCOVERY_SAVE_FAILED_MESSAGE,
    GREENHOUSE_BOARD_NOT_FOUND_MESSAGE,
    JSEARCH_REJECTED_MESSAGE_TEMPLATE,
    LEVER_COMPANY_NOT_FOUND_MESSAGE,
    SAVED_SEARCH_MISSING_QUERY_MESSAGE,
    SAVED_SEARCH_SERVICE_NOT_SET_UP_MESSAGE,
)
from app.services.discovery.discovery_fetch_errors import (
    DiscoveryPersistenceError,
    DiscoverySourceMissingQueryError,
)
from app.services.discovery.sources.greenhouse import (
    GreenhouseInvalidBoardError,
    GreenhouseTransientError,
)
from app.services.discovery.sources.jsearch import (
    JSearchAuthError,
    JSearchQuotaError,
    JSearchRequestError,
    JSearchTransientError,
)
from app.services.discovery.sources.lever import LeverInvalidSlugError, LeverTransientError

_FIXED_MESSAGES: tuple[tuple[type[Exception], str], ...] = (
    (JSearchAuthError, SAVED_SEARCH_SERVICE_NOT_SET_UP_MESSAGE),
    (JSearchTransientError, DISCOVERY_UPSTREAM_UNAVAILABLE_DETAIL),
    (GreenhouseTransientError, DISCOVERY_UPSTREAM_UNAVAILABLE_DETAIL),
    (LeverTransientError, DISCOVERY_UPSTREAM_UNAVAILABLE_DETAIL),
    (GreenhouseInvalidBoardError, GREENHOUSE_BOARD_NOT_FOUND_MESSAGE),
    (LeverInvalidSlugError, LEVER_COMPANY_NOT_FOUND_MESSAGE),
    (DiscoverySourceMissingQueryError, SAVED_SEARCH_MISSING_QUERY_MESSAGE),
    (DiscoveryPersistenceError, DISCOVERY_SAVE_FAILED_MESSAGE),
)


def stored_failure_message(exc: Exception) -> str:
    """The reason to store on the saved search for an adapter failure."""
    if isinstance(exc, JSearchQuotaError):
        return str(exc)
    if isinstance(exc, JSearchRequestError):
        return JSEARCH_REJECTED_MESSAGE_TEMPLATE.format(status=exc.status_code)
    for error_class, message in _FIXED_MESSAGES:
        if isinstance(exc, error_class):
            return message
    return DISCOVERY_FETCH_FAILED_DETAIL
