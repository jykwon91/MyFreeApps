"""Why the categorizer left an entry unsorted, when the reason is ours rather than Anthropic's.

Anthropic failures store its documented ``error.type`` (``rate_limit_error``,
``overloaded_error``...) or the shared wrapper's ``connection_error`` / ``http_<status>``.
"""
from enum import StrEnum


class CategorizerErrorCode(StrEnum):
    LOW_CONFIDENCE = "low_confidence"
    NOT_CONFIGURED = "not_configured"
    UNPARSEABLE_REPLY = "unparseable_reply"
    UNKNOWN_LIST = "unknown_list"
    UNKNOWN_FAILURE = "unknown_failure"
    DAILY_CAP_REACHED = "daily_cap_reached"
