"""Turn a failed extraction into one of our stable error codes, and log why without any content."""
import logging
import uuid

from platform_shared.extraction import (
    AnthropicFailureKind,
    ExtractionError,
    ExtractionNotConfiguredError,
    ExtractionParseError,
)

from app.core.dish_extraction_error import DishExtractionError
from app.core.extraction_error_code import ExtractionErrorCode
from app.core.extraction_reply_error import ExtractionReplyError

logger = logging.getLogger(__name__)

_BY_KIND = {
    AnthropicFailureKind.RATE_LIMITED: ExtractionErrorCode.RATE_LIMITED,
    AnthropicFailureKind.MISCONFIGURED: ExtractionErrorCode.NOT_CONFIGURED,
    AnthropicFailureKind.INPUT_REJECTED: ExtractionErrorCode.TRANSCRIPT_REJECTED,
    AnthropicFailureKind.UPSTREAM: ExtractionErrorCode.UNAVAILABLE,
}


def to_error(exc: ExtractionNotConfiguredError | ExtractionError | ExtractionReplyError, user_id: uuid.UUID) -> DishExtractionError:
    """The error to raise for ``exc``. The log line holds codes and statuses only, never the transcript or the reply.

    The shared wrapper has already logged Anthropic's documented ``error.type``; this line ties it to the caller.
    """
    kind: AnthropicFailureKind | None = None
    status: int | None = None
    error_type: str | None = None
    if isinstance(exc, ExtractionNotConfiguredError):
        code = ExtractionErrorCode.NOT_CONFIGURED
    elif isinstance(exc, ExtractionParseError | ExtractionReplyError):
        # Not JSON, cut off at max_tokens (error_type "max_tokens"), or the wrong shape.
        code = ExtractionErrorCode.BAD_REPLY
        error_type = getattr(exc, "error_type", None)
    else:
        kind, status, error_type = exc.kind, exc.status, exc.error_type
        code = _BY_KIND.get(kind, ExtractionErrorCode.UNAVAILABLE) if kind is not None else ExtractionErrorCode.UNAVAILABLE
    logger.warning(
        "dish extraction failed: user_id=%s error_code=%s kind=%s status=%s error_type=%s",
        user_id, code.value, kind, status, error_type,
    )
    return DishExtractionError(code)
