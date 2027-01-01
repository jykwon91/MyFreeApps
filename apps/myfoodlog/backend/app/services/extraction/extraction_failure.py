"""Turn a failed extraction into one of our stable error codes, and log why without any content."""
import logging
import uuid

from platform_shared.extraction import (
    AnthropicFailureKind,
    ExtractionError,
    ExtractionNotConfiguredError,
    ExtractionParseError,
    RateLimitPausedError,
)

from app.core.dish_extraction_error import DishExtractionError
from app.core.extraction_error_code import ExtractionErrorCode
from app.core.extraction_reply_error import ExtractionReplyError

logger = logging.getLogger(__name__)

_BY_KIND = {
    AnthropicFailureKind.RATE_LIMITED: ExtractionErrorCode.RATE_LIMITED,
    AnthropicFailureKind.MISCONFIGURED: ExtractionErrorCode.NOT_CONFIGURED,
    # We validate the transcript before sending it, so a request Anthropic refuses is our fault (a prompt or
    # model-id problem the owner can't fix by editing the text): a configuration fault, not a user error.
    AnthropicFailureKind.INPUT_REJECTED: ExtractionErrorCode.NOT_CONFIGURED,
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
    # A configuration fault needs the operator: ERROR (Sentry); the rest clears on its own: WARNING.
    level = logging.ERROR if code is ExtractionErrorCode.NOT_CONFIGURED else logging.WARNING
    logger.log(
        level,
        "dish extraction failed: user_id=%s error_code=%s kind=%s status=%s error_type=%s",
        user_id, code.value, kind, status, error_type,
    )
    return DishExtractionError(code)


def is_unbilled(exc: ExtractionNotConfiguredError | ExtractionError | ExtractionReplyError) -> bool:
    """True when Anthropic did not bill the call: it was never sent, or it came back as an error status.

    A reply we couldn't use, a reply cut off at max_tokens, a timeout and a dropped connection were all
    billed (or may have been), so their daily unit stays spent.
    """
    if isinstance(exc, ExtractionNotConfiguredError | RateLimitPausedError):
        return True
    return isinstance(exc, ExtractionError) and not isinstance(exc, ExtractionParseError) and exc.status is not None
