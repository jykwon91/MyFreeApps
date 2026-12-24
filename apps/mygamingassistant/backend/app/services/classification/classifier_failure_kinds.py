"""Translate the shared Anthropic failure classification into what the lineup sync does next.

``platform_shared.extraction.anthropic_errors.map_anthropic_error`` decides
what went wrong (and logs Anthropic's ``error.type``); this decides whether
the sync retries the chapter freely, counts the attempt, or stops.
"""
from __future__ import annotations

from typing import Final

from platform_shared.extraction.anthropic_errors import AnthropicFailure, AnthropicFailureKind

from app.services.classification.classifier_failure_kind import ClassifierFailureKind

# 4xx statuses the shared mapper calls UPSTREAM because they clear on their own
# (408 request timeout, 409 conflict, 499 client closed request).
_TRANSIENT_CLIENT_STATUSES: Final = frozenset({408, 409, 499})


def failure_kind_for(failure: AnthropicFailure) -> ClassifierFailureKind:
    if failure.kind is AnthropicFailureKind.MISCONFIGURED:
        return ClassifierFailureKind.CONFIG
    if failure.kind is AnthropicFailureKind.INPUT_REJECTED:
        return ClassifierFailureKind.CHAPTER
    # MGA's own rule: any other 4xx is about this request, so it counts.
    if (
        failure.kind is AnthropicFailureKind.UPSTREAM
        and failure.status is not None
        and 400 <= failure.status < 500
        and failure.status not in _TRANSIENT_CLIENT_STATUSES
    ):
        return ClassifierFailureKind.CHAPTER
    return ClassifierFailureKind.TRANSIENT
