"""A failed Anthropic call as every classifier reports it, through the shared error mapping."""
from __future__ import annotations

import logging
from dataclasses import dataclass

import anthropic
from platform_shared.extraction.anthropic_errors import map_anthropic_error

from app.services.classification.classifier_failure_kind import ClassifierFailureKind
from app.services.classification.classifier_failure_kinds import failure_kind_for


@dataclass(frozen=True)
class ClassifierApiFailure:
    """What a classifier puts on its failed result for one SDK error."""

    error_codes: list[str]
    reasoning: str
    failure_kind: ClassifierFailureKind
    api_status: int | None


def classifier_api_failure(exc: anthropic.APIError, *, log_prefix: str, logger: logging.Logger) -> ClassifierApiFailure:
    """Map ``exc`` (logging Anthropic's ``error.type`` and status) to the fields of a failed result.

    The error code is Anthropic's own ``error.type`` (``http_<status>`` when the
    body has none, ``connection_error`` for a transport failure), never text
    taken from the message.
    """
    failure = map_anthropic_error(exc, log_prefix=log_prefix, logger=logger)
    return ClassifierApiFailure(
        error_codes=[failure.error_type],
        reasoning=f"Claude API error ({failure.kind}, status={failure.status})",
        failure_kind=failure_kind_for(failure),
        api_status=failure.status,
    )
