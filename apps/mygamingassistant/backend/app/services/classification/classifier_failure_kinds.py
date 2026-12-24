"""Map an Anthropic SDK exception onto a :class:`ClassifierFailureKind` (by class, status and error type, never by message)."""
from __future__ import annotations

import anthropic

from app.services.classification.classifier_failure_kind import ClassifierFailureKind

_CONFIG_STATUS_ERRORS: tuple[type[anthropic.APIStatusError], ...] = (
    anthropic.AuthenticationError,
    anthropic.PaymentRequiredError,
    anthropic.PermissionDeniedError,
    anthropic.NotFoundError,
)
# The body's ``error.type`` for a fault no chapter can get past, whatever the status code.
_CONFIG_ERROR_TYPES: frozenset[str] = frozenset(
    {"authentication_error", "permission_error", "billing_error", "not_found_error"}
)
_TRANSIENT_STATUS_ERRORS: tuple[type[anthropic.APIStatusError], ...] = (
    anthropic.RateLimitError,
    anthropic.InternalServerError,
    anthropic.ConflictError,
    anthropic.RequestTimeoutError,
    anthropic.ClientClosedRequestError,
)


def failure_kind_for(exc: anthropic.APIError) -> ClassifierFailureKind:
    if isinstance(exc, _CONFIG_STATUS_ERRORS) or getattr(exc, "type", None) in _CONFIG_ERROR_TYPES:
        return ClassifierFailureKind.CONFIG
    if isinstance(exc, _TRANSIENT_STATUS_ERRORS):
        return ClassifierFailureKind.TRANSIENT
    if isinstance(exc, anthropic.APIStatusError):
        return ClassifierFailureKind.CHAPTER
    # APIConnectionError / APITimeoutError and any other non-status API error.
    return ClassifierFailureKind.TRANSIENT
