"""Map an Anthropic SDK exception onto a :class:`ClassifierFailureKind` (by class and status, never by message)."""
from __future__ import annotations

import anthropic

from app.services.classification.classifier_failure_kind import ClassifierFailureKind

_CONFIG_STATUS_ERRORS: tuple[type[anthropic.APIStatusError], ...] = (
    anthropic.AuthenticationError,
    anthropic.PermissionDeniedError,
    anthropic.NotFoundError,
)
_TRANSIENT_STATUS_ERRORS: tuple[type[anthropic.APIStatusError], ...] = (
    anthropic.RateLimitError,
    anthropic.InternalServerError,
    anthropic.ConflictError,
)
# 402 billing_error has no SDK class of its own.
_BILLING_STATUS = 402


def failure_kind_for(exc: anthropic.APIError) -> ClassifierFailureKind:
    if isinstance(exc, _CONFIG_STATUS_ERRORS):
        return ClassifierFailureKind.CONFIG
    if isinstance(exc, _TRANSIENT_STATUS_ERRORS):
        return ClassifierFailureKind.TRANSIENT
    if isinstance(exc, anthropic.APIStatusError):
        if exc.status_code == _BILLING_STATUS:
            return ClassifierFailureKind.CONFIG
        return ClassifierFailureKind.CHAPTER
    # APIConnectionError / APITimeoutError and any other non-status API error.
    return ClassifierFailureKind.TRANSIENT
