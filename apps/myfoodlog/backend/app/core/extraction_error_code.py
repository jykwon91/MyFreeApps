"""The stable ``detail.code`` of a failed dish extraction, so the phone can branch on it.

Anthropic's own ``error.type`` is logged, never returned: these are ours.
"""
from enum import StrEnum


class ExtractionErrorCode(StrEnum):
    DAILY_CAP_REACHED = "daily_cap_reached"
    # Anthropic rate limited the call (or the shared throttle is holding calls back): try again shortly.
    RATE_LIMITED = "extraction_rate_limited"
    # Overloaded, 5xx, timeout or unreachable: try again later.
    UNAVAILABLE = "extraction_unavailable"
    # The API key is missing, or Anthropic rejected its credentials, permissions, billing or the model id.
    NOT_CONFIGURED = "extraction_not_configured"
    # Anthropic refused this transcript as input: the same text won't be accepted later.
    TRANSCRIPT_REJECTED = "transcript_rejected"
    # The model answered, but not with a usable result (not JSON, cut off, or the wrong shape).
    BAD_REPLY = "extraction_bad_reply"
