"""Turn a categorizer reply (or failure) into the entry's new fields. Pure."""
from typing import Any

from app.core.categorizer_constants import CONFIDENCE_THRESHOLD
from app.core.categorizer_error_code import CategorizerErrorCode
from app.core.categorizer_list_option import CategorizerListOption
from app.core.categorizer_outcome import CategorizerOutcome
from app.core.category_status import CategoryStatus
from app.core.list_kind import ListKind
from app.schemas.quick_list.categorizer_reply import CategorizerReply


def decide(reply: CategorizerReply, chosen: CategorizerListOption) -> CategorizerOutcome:
    """Sort into ``chosen`` when Claude is sure enough; otherwise leave it on its current list.

    An unsure pick is kept as the suggestion, unless it was Unsorted itself (nothing to confirm).
    """
    if reply.confidence < CONFIDENCE_THRESHOLD:
        suggested_list_id = None
        if not chosen.is_system:
            suggested_list_id = chosen.id
        return CategorizerOutcome(
            status=CategoryStatus.FAILED,
            confidence=reply.confidence,
            error=CategorizerErrorCode.LOW_CONFIDENCE.value,
            suggested_list_id=suggested_list_id,
        )
    consume_tag = reply.consume_tag if chosen.kind == ListKind.CONSUME else None
    return CategorizerOutcome(
        status=CategoryStatus.SORTED,
        list_id=chosen.id,
        confidence=reply.confidence,
        consume_tag=consume_tag,
    )


def failed(error: str) -> CategorizerOutcome:
    return CategorizerOutcome(status=CategoryStatus.FAILED, error=error)


def entry_values(outcome: CategorizerOutcome) -> dict[str, Any]:
    """The entry columns to write for ``outcome``."""
    values: dict[str, Any] = {
        "category_status": outcome.status.value,
        "confidence": outcome.confidence,
        "category_error": outcome.error,
        "suggested_list_id": outcome.suggested_list_id,
    }
    if outcome.list_id is None:
        return values
    # A sort sets the list and, with it, the tag: none unless the list is a consume list.
    values["list_id"] = outcome.list_id
    values["consume_tag"] = None
    if outcome.consume_tag is not None:
        values["consume_tag"] = outcome.consume_tag.value
    return values
