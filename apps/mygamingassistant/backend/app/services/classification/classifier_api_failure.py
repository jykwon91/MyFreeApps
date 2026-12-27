"""A failed Anthropic call as every classifier reports it, through the shared error mapping."""
from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any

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


def classifier_api_failure(
    exc: anthropic.APIError, *, log_prefix: str, logger: logging.Logger, item: str, item_id: Any
) -> ClassifierApiFailure:
    """Map ``exc`` to the fields of a failed result, logging which ``item`` (chapter, lineup) it hit.

    The shared mapper logs Anthropic's ``error.type`` and status but not which
    chapter or lineup was being classified; the line logged here adds that
    (``item`` names the kind of id, ``item_id`` is its value), so a rate-limit
    storm or a run of rejections can be traced to the items it hit. No message text.

    The error code is Anthropic's own ``error.type`` (``http_<status>`` when the
    body has none, ``connection_error`` for a transport failure), never text
    taken from the message.
    """
    failure = map_anthropic_error(exc, log_prefix=log_prefix, logger=logger)
    logger.warning(
        "%s: classifier call failed: %s=%r error_type=%s status=%s",
        log_prefix, item, item_id, failure.error_type, failure.status,
    )
    return ClassifierApiFailure(
        error_codes=[failure.error_type],
        reasoning=f"Claude API error ({failure.kind}, status={failure.status})",
        failure_kind=failure_kind_for(failure),
        api_status=failure.status,
    )
